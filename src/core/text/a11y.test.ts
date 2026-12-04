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

import { describe, expect, it } from 'vitest'

import { A11Y, spokenDigits } from './a11y'

describe('a11y text', () => {
  it('spells a cell out in words, with its digits in order', () => {
    expect(A11Y.cell.name(3, 4)).toBe('Row 3, column 4')
    expect(A11Y.cell.row(3)).toBe('Row 3')
    expect(A11Y.cell.digit(7)).toBe('digit 7')
    expect(spokenDigits([1, 2, 3])).toBe('1, 2, 3')
    expect(A11Y.cell.candidates([5, 9])).toBe('candidates 5, 9')
  })
})
