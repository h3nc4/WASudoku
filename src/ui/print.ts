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

import type { PrintView } from '../core/game/selectors'
import type { PrintText } from '../core/text/print'

export const PRINT_ROOT_ID = 'print-root'

function gridOf(
  doc: Document,
  digits: readonly (number | null)[],
  givens: readonly (number | null)[],
): HTMLElement {
  const grid = doc.createElement('div')
  grid.className = 'sheet-grid'
  digits.forEach((digit, at) => {
    const cell = doc.createElement('div')
    cell.className = 'sheet-cell'
    if (digit !== null) cell.textContent = String(digit)
    if (givens[at] !== null) cell.dataset['given'] = ''
    grid.append(cell)
  })
  return grid
}

function sheetOf(doc: Document, heading: string, detail: string, grid: HTMLElement) {
  const sheet = doc.createElement('section')
  sheet.className = 'sheet'
  const title = doc.createElement('h2')
  title.textContent = heading
  const meta = doc.createElement('p')
  meta.textContent = detail
  sheet.append(title, meta, grid)
  return sheet
}

export function buildSheets(
  doc: Document,
  view: PrintView,
  withSolution: boolean,
  text: PrintText,
): HTMLElement {
  const root = doc.createElement('div')
  root.id = PRINT_ROOT_ID
  root.setAttribute('aria-hidden', 'true')
  const level = view.difficulty === null ? text.custom : text.difficulties[view.difficulty]
  root.append(
    sheetOf(doc, `WASudoku · ${text.puzzle}`, level, gridOf(doc, view.puzzle, view.puzzle)),
  )
  if (withSolution && view.solution !== null) {
    const grid = gridOf(doc, view.solution, view.puzzle)
    root.append(sheetOf(doc, `WASudoku · ${text.solution}`, level, grid))
  }
  return root
}

export function printSheets(
  doc: Document,
  view: PrintView,
  withSolution: boolean,
  text: PrintText,
): void {
  const win = doc.defaultView
  if (win === null) return
  doc.getElementById(PRINT_ROOT_ID)?.remove()
  const root = buildSheets(doc, view, withSolution, text)
  doc.body.append(root)
  win.addEventListener(
    'afterprint',
    () => {
      root.remove()
    },
    { once: true },
  )
  win.print()
}
