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

import type { Digit } from '../digits'

/** Digits as a screen reader hears them: "1, 2, 3" keeps the visible digits in order within a name. */
export const spokenDigits = (digits: readonly Digit[]): string => digits.join(', ')

export type ModeKey = 'normal' | 'candidate' | 'center'

/** Words a screen reader hears that the sighted layout draws with colour, position or shape. */
export interface A11yText {
  readonly board: {
    readonly label: string
    readonly help: string
  }
  readonly cell: {
    readonly row: (row: number) => string
    readonly name: (row: number, column: number) => string
    readonly empty: string
    readonly digit: (digit: Digit) => string
    readonly given: string
    readonly candidates: (digits: readonly Digit[]) => string
    readonly centerNotes: (digits: readonly Digit[]) => string
    readonly wrong: string
    readonly hintTarget: string
    readonly hintReason: string
  }
  readonly announce: {
    readonly paused: string
    readonly resumed: string
    readonly mode: Readonly<Record<ModeKey, string>>
  }
  readonly display: {
    readonly button: string
    readonly highContrast: string
    readonly safeHighlight: string
  }
}

/** The text the page speaks, English only since the page has no language switch. */
export const A11Y: A11yText = {
  board: {
    label: 'Sudoku board',
    help: 'Arrow keys move between cells. Digits fill a cell, and N changes the input mode. Home, End, Page Up and Page Down jump along the board.',
  },
  cell: {
    row: (row) => `Row ${String(row)}`,
    name: (row, column) => `Row ${String(row)}, column ${String(column)}`,
    empty: 'empty',
    digit: (digit) => `digit ${String(digit)}`,
    given: 'given',
    candidates: (digits) => `candidates ${spokenDigits(digits)}`,
    centerNotes: (digits) => `center notes ${spokenDigits(digits)}`,
    wrong: 'wrong',
    hintTarget: 'hint target',
    hintReason: 'hint reason',
  },
  announce: {
    paused: 'Game paused.',
    resumed: 'Game resumed.',
    mode: { normal: 'Pen mode.', candidate: 'Corner notes mode.', center: 'Center notes mode.' },
  },
  display: {
    button: 'Display options',
    highContrast: 'High contrast',
    safeHighlight: 'Color-blind-safe highlights',
  },
}
