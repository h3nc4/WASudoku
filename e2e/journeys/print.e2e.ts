/*
 * Copyright (C) 2025-2026  Henrique Almeida
 * This file is part of WASudoku.
 *
 * WASudoku is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * WASudoku is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with WASudoku.  If not, see <https://www.gnu.org/licenses/>.
 */

import type { Page } from '@playwright/test'

import { expect, expectAccessible, savedGame, test } from '../fixtures'

const MM = 3.7795275591
const PRINTABLE_WIDTH_MM = 180
const PAGES = /\/Type\s*\/Page\b/g

const choose = async (page: Page, name: string) => {
  await page.getByRole('button', { name: 'Share puzzle' }).click()
  await page.getByRole('menuitem', { name, exact: true }).click()
}

// The dialog is not scriptable, so print is stubbed and the page is read in print media.
async function stubPrint(page: Page) {
  await page.evaluate(() => {
    window.print = () => undefined
  })
}

test('print menu entries lay out sheets in light ink whatever the theme', async ({
  page,
  open,
}) => {
  await open({ game: savedGame() })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expectAccessible(page, 'share menu with print entries')
  await stubPrint(page)
  await choose(page, 'Print puzzle and solution')
  await page.emulateMedia({ media: 'print' })

  const sheets = page.locator('#print-root .sheet')
  await expect(sheets).toHaveCount(2)
  await expect(page.locator('main')).toBeHidden()
  await expect(page.locator('header')).toBeHidden()
  await expect(sheets.nth(0).locator('.sheet-cell[data-given]')).toHaveCount(30)
  await expect(sheets.nth(1).locator('.sheet-cell').first()).toHaveText('5')

  const ink = await page.evaluate(() => {
    const given = document.querySelector('.sheet-cell[data-given]')!
    return {
      paper: getComputedStyle(document.body).backgroundColor,
      digit: getComputedStyle(given).color,
      grid: document.querySelector('.sheet-grid')!.getBoundingClientRect().width,
    }
  })
  expect(ink.paper).toBe('rgb(255, 255, 255)')
  expect(ink.digit).toBe('rgb(0, 0, 0)')
  expect(ink.grid / MM).toBeLessThanOrEqual(PRINTABLE_WIDTH_MM)
})

test('print makes one page for the puzzle and two with its solution @chromium-only', async ({
  page,
  open,
}) => {
  await open({ game: savedGame() })
  await stubPrint(page)
  // A PDF fires afterprint and removes the sheets. Each one starts from the menu.
  const pages = async (entry: string, format: 'A4' | 'Letter') => {
    await choose(page, entry)
    return (await page.pdf({ format })).toString('latin1').match(PAGES)?.length
  }

  for (const format of ['A4', 'Letter'] as const) {
    expect(await pages('Print puzzle', format)).toBe(1)
    expect(await pages('Print puzzle and solution', format)).toBe(2)
  }
})

test('print entries wait for a puzzle', async ({ page, open }) => {
  await open()
  await page.getByRole('button', { name: 'Share puzzle' }).click()
  await expect(page.getByRole('menuitem', { name: 'Print puzzle', exact: true })).toBeDisabled()
  await expect(page.getByRole('menuitem', { name: 'Print puzzle and solution' })).toBeDisabled()
})
