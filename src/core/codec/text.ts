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

import { CELL_COUNT } from '../geometry'

/** The reason a text was refused. */
export type TextRefusal = 'empty' | 'length' | 'character'

export type ParsedText =
  | { readonly ok: true; readonly puzzle: string }
  | { readonly ok: false; readonly reason: TextRefusal }

/** More than any bordered grid needs, so a huge paste is refused before it is scanned. */
const MAX_LENGTH = 2048
const INVISIBLE = /[\u200B-\u200D\u2060\uFEFF]/g
const LINE_BREAK = /\r\n|[\n\r\u2028\u2029]/
const SEPARATORS = /[\s|+]/g
const BLANK = /[0_-]/g
const CELL = /^[1-9.]$/
const BORDER_ONLY = /^[\s+\-=|]*$/

const isBorder = (line: string): boolean => line.includes('+') && BORDER_ONLY.test(line)
const isRule = (line: string): boolean => /[-=]/.test(line) && BORDER_ONLY.test(line)
const isCells = (cells: string): boolean => Array.from(cells).every((char) => CELL.test(char))

/** The cells in a set of lines, with separators gone and every blank written as '.'. */
const cellsOf = (lines: readonly string[]): string =>
  lines.join('').replaceAll(SEPARATORS, '').replaceAll(BLANK, '.')

/** Reads 81 cells of 1-9 and '.' out of text, where '0', '_' and '-' also blank a cell. */
export function parsePuzzleText(text: string): ParsedText {
  if (text.length > MAX_LENGTH) return { ok: false, reason: 'length' }
  const lines = text.normalize('NFKC').replaceAll(INVISIBLE, '').split(LINE_BREAK)
  if (lines.every((line) => line.trim() === '')) return { ok: false, reason: 'empty' }
  // A blank row of dashes can pass for a border, so the grid is read again with its lines kept.
  const bordered = cellsOf(lines.filter((line) => !isBorder(line)))
  const reads = [bordered, cellsOf(lines), cellsOf(lines.filter((line) => !isRule(line)))]
  const found = reads.find((cells) => cells.length === CELL_COUNT && isCells(cells))
  if (found !== undefined) return { ok: true, puzzle: found }
  return { ok: false, reason: isCells(bordered) ? 'length' : 'character' }
}
