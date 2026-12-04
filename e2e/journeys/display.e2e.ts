/*
 * Copyright (C) 2026  Henrique Almeida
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

import { board, cell, expect, expectAccessible, savedGame, test } from '../fixtures'

const html = (page: Page) => page.locator('html')
const choice = (page: Page, name: string) => page.getByRole('menuitemcheckbox', { name })

async function choose(page: Page, name: string) {
  await page.getByRole('button', { name: 'Display options' }).click()
  await choice(page, name).click()
}

test('display options restyle the page, survive a reload and pass the axe contrast rule', async ({
  page,
  open,
}) => {
  await open({ game: savedGame() })
  await expect(html(page)).not.toHaveAttribute('data-contrast')
  await expect(html(page)).not.toHaveAttribute('data-highlight')

  await choose(page, 'High contrast')
  await expect(html(page)).toHaveAttribute('data-contrast', 'high')
  await choose(page, 'Color-blind-safe highlights')
  await expect(html(page)).toHaveAttribute('data-highlight', 'safe')

  await page.getByRole('button', { name: 'Display options' }).click()
  await expect(choice(page, 'High contrast')).toHaveAttribute('aria-checked', 'true')
  await expect(choice(page, 'Color-blind-safe highlights')).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')

  await page.reload()
  await expect(html(page)).toHaveAttribute('data-contrast', 'high')
  await expect(html(page)).toHaveAttribute('data-highlight', 'safe')

  for (const theme of ['dark', 'light']) {
    if ((await html(page).getAttribute('data-theme')) !== theme) {
      await page.getByRole('button', { name: 'Toggle theme' }).click()
    }
    await cell(page, 2).click()
    await expectAccessible(page, `${theme} theme with both display options`)
  }

  await choose(page, 'High contrast')
  await expect(html(page)).not.toHaveAttribute('data-contrast')
  await page.reload()
  await expect(html(page)).not.toHaveAttribute('data-contrast')
  await expect(html(page)).toHaveAttribute('data-highlight', 'safe')
})

test('the display menu works from the keyboard', async ({ page, open }) => {
  await open({ game: savedGame() })
  const button = page.getByRole('button', { name: 'Display options' })
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(choice(page, 'High contrast')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(choice(page, 'Color-blind-safe highlights')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(html(page)).toHaveAttribute('data-highlight', 'safe')
  await expect(button).toBeFocused()
})

test('the board names each cell and moves by the keyboard alone', async ({ page, open }) => {
  await open({ game: savedGame() })
  await expect(board(page)).toHaveAccessibleName('Sudoku board')
  await expect(board(page)).toHaveAccessibleDescription(/Arrow keys move between cells/)
  await expect(cell(page, 0)).toHaveAccessibleName('Row 1, column 1, digit 5, given')
  await cell(page, 40).focus()
  await page.keyboard.press('PageDown')
  await expect(cell(page, 67)).toBeFocused()
  await page.keyboard.press('PageUp')
  await expect(cell(page, 40)).toBeFocused()
  await page.keyboard.press('Control+Home')
  await expect(cell(page, 0)).toBeFocused()
  await expect(board(page).getByRole('row')).toHaveCount(9)
})

test('the arrows move focus on a revealed board, where left and right step the solution', async ({
  page,
  open,
}) => {
  await open({ game: savedGame() })
  await page.locator('#solve-button').click()
  await page
    .getByRole('alertdialog', { name: 'Reveal the solution?' })
    .getByRole('button', { name: 'Reveal solution' })
    .click()
  await expect(page.locator('#steps-panel')).toBeVisible()
  await cell(page, 40).focus()
  await page.keyboard.press('ArrowDown')
  await expect(cell(page, 49)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(cell(page, 40)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(cell(page, 40)).toBeFocused()
})
