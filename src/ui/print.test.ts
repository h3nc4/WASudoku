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

import { afterEach, describe, expect, it, vi } from 'vitest'

import { PUZZLE, SOLUTION } from '../../e2e/saves'
import type { PrintView } from '../core/game/selectors'
import { PRINT_TEXT } from '../core/text/print'
import { buildSheets, PRINT_ROOT_ID, printSheets } from './print'

const EN = PRINT_TEXT
const read = (text: string) => Array.from(text, (char) => (char === '0' ? null : Number(char)))
const view = {
  difficulty: 'easy',
  puzzle: read(PUZZLE),
  solution: read(SOLUTION),
} as PrintView
const digits = (root: Element) =>
  [...root.querySelectorAll('.sheet')].map((sheet) =>
    [...sheet.querySelectorAll('.sheet-cell')].map((cell) => cell.textContent).join(''),
  )

describe('buildSheets', () => {
  it('draws the givens alone on the puzzle page', () => {
    const root = buildSheets(document, view, false, EN)
    expect(root.id).toBe(PRINT_ROOT_ID)
    expect(digits(root)).toEqual([PUZZLE.replaceAll('0', '')])
    expect(root.querySelector('h2')).toHaveTextContent('WASudoku · Puzzle')
    expect(root.querySelector('p')).toHaveTextContent('Easy')
    expect(root.querySelectorAll('.sheet-cell')).toHaveLength(81)
    expect(root.querySelectorAll('[data-given]')).toHaveLength(30)
  })

  it('adds a solution page that keeps the givens marked', () => {
    const root = buildSheets(document, view, true, EN)
    expect(digits(root)).toEqual([PUZZLE.replaceAll('0', ''), SOLUTION])
    expect(root.querySelectorAll('.sheet')[1].querySelectorAll('[data-given]')).toHaveLength(30)
    expect(root.querySelectorAll('h2')[1]).toHaveTextContent('Solution')
  })

  it('leaves the solution page out when the solution is unknown', () => {
    const root = buildSheets(document, { ...view, solution: null, difficulty: null }, true, EN)
    expect(root.querySelectorAll('.sheet')).toHaveLength(1)
    expect(root.querySelector('p')).toHaveTextContent('Custom')
  })
})

describe('printSheets', () => {
  afterEach(() => {
    document.getElementById(PRINT_ROOT_ID)?.remove()
    vi.restoreAllMocks()
  })

  it('prints the sheets and removes them once printing ends', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined)
    printSheets(document, view, false, EN)
    printSheets(document, view, true, EN)
    expect(print).toHaveBeenCalledTimes(2)
    expect(document.querySelectorAll(`#${PRINT_ROOT_ID}`)).toHaveLength(1)
    window.dispatchEvent(new Event('afterprint'))
    expect(document.getElementById(PRINT_ROOT_ID)).toBeNull()
  })

  it('does nothing for a document without a window', () => {
    const detached = document.implementation.createHTMLDocument('')
    printSheets(detached, view, false, EN)
    expect(detached.getElementById(PRINT_ROOT_ID)).toBeNull()
  })
})
