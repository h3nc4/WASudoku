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

import {
  AMBIGUOUS,
  cell,
  closeAnalysis,
  difficulty,
  expect,
  expectAccessible,
  mistakes,
  paste,
  PUZZLE,
  readBoard,
  test,
} from '../fixtures'

const R1C3 = 2
const PUZZLE_DIGITS = PUZZLE.replaceAll('0', '.')
const toast = (page: Page, text: string) => page.getByText(text, { exact: true })
const BAD_PASTE = 'The text is not a puzzle of 81 cells with blanks as . 0 _ or -.'
const SEVERAL = 'Puzzle has more than one solution, so it needs more clues.'
const UNSOLVABLE = 'Puzzle has no solution, so it cannot be played.'
const CONFLICT = 'Puzzle repeats a digit in a row, column or box.'
// Row 1 holds 1 to 8 and column 9 holds a 9 below it, so R1C9 has no digit left and no digit repeats.
const NO_SOLUTION = `12345678.${'.'.repeat(44)}9${'.'.repeat(27)}`
const START = 'Start Puzzle'
const chunks = (text: string, size: number): string[] =>
  text.match(new RegExp(`.{${size}}`, 'g')) ?? []
const RULE = '+-------+-------+-------+'
const BOXED = [
  RULE,
  ...chunks(PUZZLE_DIGITS, 27).flatMap((band) => [
    ...chunks(band, 9).map((row) => `| ${chunks(row, 3).join(' | ')} |`),
    RULE,
  ]),
].join('\n')

test('shared link offers its puzzle, validates it and starts play', async ({ page, open }) => {
  await open({ path: `/?p=${PUZZLE}` })
  const offer = page.getByRole('alertdialog', { name: 'Start this puzzle?' })
  await expect(offer).toBeVisible()
  await expect(page).not.toHaveURL(/[?&]p=/)
  await expectAccessible(page, 'shared puzzle offer')

  await offer.getByRole('button', { name: 'Start puzzle' }).click()
  await expect(toast(page, 'Puzzle is valid and has a unique solution.')).toBeVisible()
  await expect(difficulty(page)).toHaveText('Custom')
  await expect.poll(() => readBoard(page)).toBe(PUZZLE_DIGITS)

  // Validation found the solution. A wrong digit then counts as a mistake.
  await cell(page, R1C3).click()
  await page.keyboard.press('1')
  await expect(mistakes(page)).toHaveText('1/3')
})

test('Create Your Own takes a pasted puzzle and refuses bad ones', async ({ page, open }) => {
  await open()
  await page.getByRole('button', { name: 'Create Your Own' }).click()
  await expect(page.getByRole('button', { name: 'Start Puzzle' })).toBeDisabled()
  await expectAccessible(page, 'custom puzzle entry')

  await cell(page, 0).click()
  await paste(cell(page, 0), 'not a sudoku')
  await expect(toast(page, BAD_PASTE)).toBeVisible()
  await expect.poll(() => readBoard(page)).toBe('.'.repeat(81))

  await paste(cell(page, 0), AMBIGUOUS)
  await expect(toast(page, 'Board imported from clipboard.')).toBeVisible()
  await page.getByRole('button', { name: 'Start Puzzle' }).click()
  await expect(toast(page, SEVERAL)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start Puzzle' })).toBeEnabled()

  await cell(page, 0).click()
  await paste(cell(page, 0), PUZZLE)
  await expect.poll(() => readBoard(page)).toBe(PUZZLE_DIGITS)
  await page.getByRole('button', { name: 'Start Puzzle' }).click()
  await expect(toast(page, 'Puzzle is valid and has a unique solution.')).toBeVisible()
  await expect(difficulty(page)).toHaveText('Custom')
  await expect(mistakes(page)).toHaveText('0/3')
})

test('Create Your Own refuses each kind of bad puzzle with its own message', async ({
  page,
  open,
}) => {
  await open()
  await page.getByRole('button', { name: 'Create Your Own' }).click()
  const cases = [
    [NO_SOLUTION, UNSOLVABLE],
    [`11${'.'.repeat(79)}`, CONFLICT],
    [AMBIGUOUS, SEVERAL],
  ] as const
  for (const [puzzle, message] of cases) {
    await cell(page, 0).click()
    await paste(cell(page, 0), puzzle)
    await page.getByRole('button', { name: START }).click()
    await expect(toast(page, message)).toBeVisible()
    await expect(difficulty(page)).not.toHaveText('Custom')
    await expect(page.getByRole('button', { name: START })).toBeEnabled()
  }
})

test('Create Your Own reads a bordered grid with dashes for blanks', async ({ page, open }) => {
  await open()
  await page.getByRole('button', { name: 'Create Your Own' }).click()
  await cell(page, 0).click()
  await paste(cell(page, 0), BOXED.replaceAll('.', '-'))
  await expect(toast(page, 'Board imported from clipboard.')).toBeVisible()
  await expect.poll(() => readBoard(page)).toBe(PUZZLE_DIGITS)
  await page.getByRole('button', { name: START }).click()
  await expect(toast(page, 'Puzzle is valid and has a unique solution.')).toBeVisible()
})

test('a shared link in other blanks is offered and refused after Start when it has several solutions', async ({
  page,
  open,
}) => {
  await open({ path: `/?p=${AMBIGUOUS.replaceAll('.', '_')}` })
  const offer = page.getByRole('alertdialog', { name: 'Start this puzzle?' })
  await expect(offer).toBeVisible()
  await offer.getByRole('button', { name: 'Start puzzle' }).click()
  await expect(toast(page, SEVERAL)).toBeVisible()
  await expect(page.getByRole('button', { name: START })).toBeEnabled()
})

test('a typed puzzle comes back in entry after a reload and still needs validation', async ({
  page,
  open,
}) => {
  await open()
  await page.getByRole('button', { name: 'Create Your Own' }).click()
  await cell(page, 0).click()
  await paste(cell(page, 0), AMBIGUOUS)
  await expect.poll(() => readBoard(page)).toBe(AMBIGUOUS)
  await page.reload()
  await expect.poll(() => readBoard(page)).toBe(AMBIGUOUS)
  await page.getByRole('button', { name: START }).click()
  await expect(toast(page, SEVERAL)).toBeVisible()
})

test('Paste puzzle reads the clipboard and offers its puzzle @chromium-only', async ({
  page,
  context,
  open,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open()
  await page.evaluate((text) => navigator.clipboard.writeText(text), BOXED)
  await page.getByRole('button', { name: 'Paste Puzzle' }).click()
  const offer = page.getByRole('alertdialog', { name: 'Start this puzzle?' })
  await expect(offer).toBeVisible()
  await offer.getByRole('button', { name: 'Start puzzle' }).click()
  await expect(toast(page, 'Puzzle is valid and has a unique solution.')).toBeVisible()
  await expect.poll(() => readBoard(page)).toBe(PUZZLE_DIGITS)
})

test('Create Your Own opens the analysis only for a puzzle typed in', async ({ page, open }) => {
  await open()
  await page.getByRole('button', { name: 'Create Your Own' }).click()
  for (const [index, char] of Array.from(PUZZLE).entries()) {
    if (char === '0') continue
    await cell(page, index).click()
    await page.keyboard.press(char)
  }
  await page.getByRole('button', { name: 'Start Puzzle' }).click()
  await closeAnalysis(page)
  await expect(difficulty(page)).toHaveText('Custom')
})
