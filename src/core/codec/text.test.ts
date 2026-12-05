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

import { parsePuzzleText } from './text'

const PUZZLE = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79'
const ROWS = PUZZLE.match(/.{9}/g) ?? []

const puzzleOf = (text: string): string | null => {
  const parsed = parsePuzzleText(text)
  return parsed.ok ? parsed.puzzle : null
}

const INVISIBLE = [0xfeff, 0x200b, 0x2060].map((code) => String.fromCodePoint(code))
const NBSP = String.fromCodePoint(0xa0)
const spaced = (row: string): string => Array.from(row).join(' ')
const thirds = (row: string, bar: string): string =>
  [row.slice(0, 3), row.slice(3, 6), row.slice(6)].join(bar)

const BOXED = [
  '+-------+-------+-------+',
  ...[0, 1, 2].map((r) => `| ${thirds(spaced(ROWS[r] ?? ''), ' | ')} |`),
  '+-------+-------+-------+',
  ...[3, 4, 5].map((r) => `| ${thirds(spaced(ROWS[r] ?? ''), ' | ')} |`),
  '+-------+-------+-------+',
  ...[6, 7, 8].map((r) => `| ${thirds(spaced(ROWS[r] ?? ''), ' | ')} |`),
  '+-------+-------+-------+',
].join('\n')

const SEPARATED = [
  ...[0, 1, 2].map((r) => thirds(ROWS[r] ?? '', '|')),
  '---+---+---',
  ...[3, 4, 5].map((r) => thirds(ROWS[r] ?? '', '|')),
  '---+---+---',
  ...[6, 7, 8].map((r) => thirds(ROWS[r] ?? '', '|')),
].join('\n')

describe('parsePuzzleText', () => {
  it.each([
    ['dots', PUZZLE],
    ['zeros', PUZZLE.replaceAll('.', '0')],
    ['underscores', PUZZLE.replaceAll('.', '_')],
    ['dashes', PUZZLE.replaceAll('.', '-')],
    ['mixed blanks', PUZZLE.replace('..7', '0_7').replace('.6.', '-6-')],
    ['surrounding whitespace', `\n  ${PUZZLE}\t\n`],
    ['one row a line', ROWS.join('\n')],
    ['one row a line with CRLF', ROWS.join('\r\n')],
    ['one row a line with CR', ROWS.join('\r')],
    ['spaced cells', ROWS.map(spaced).join('\n')],
    ['commonly wrapped halves', `${PUZZLE.slice(0, 40)}\n${PUZZLE.slice(40)}`],
    ['pipes between boxes', ROWS.map((row) => thirds(row, '|')).join('\n')],
    ['pipes and plus rules', SEPARATED],
    ['a boxed grid with plus corners', BOXED],
    ['dash blanks in a boxed grid', BOXED.replaceAll('.', '-')],
    ['zero blanks and plus rules', SEPARATED.replaceAll('.', '0')],
    ['dash blanks and plus rules', SEPARATED.replaceAll('.', '-')],
    ['full width digits', PUZZLE.replace('53', '５３')],
    [
      'invisible characters',
      `${INVISIBLE[0]}${PUZZLE.slice(0, 30)}${INVISIBLE[1]}${PUZZLE.slice(30)}${INVISIBLE[2]}`,
    ],
    ['non breaking spaces', ROWS.join(NBSP)],
    ['plus signs between boxes on one line', thirds(PUZZLE, '+')],
  ])('reads %s', (_, text) => {
    expect(puzzleOf(text)).toBe(PUZZLE)
  })

  it('keeps a blank row of dashes that a plus rule could be mistaken for', () => {
    const blankRow = ['---+---+---', ...ROWS.slice(1).map((row) => thirds(row, '+'))].join('\n')
    expect(puzzleOf(blankRow)).toBe(`${'.'.repeat(9)}${ROWS.slice(1).join('')}`)
  })

  it('reads a grid of only dashes as an empty board', () => {
    expect(puzzleOf('-'.repeat(81))).toBe('.'.repeat(81))
    expect(puzzleOf(Array.from({ length: 9 }, () => '-'.repeat(9)).join('\n'))).toBe('.'.repeat(81))
  })

  it('reads a bar of dashes between rows apart from blank cells', () => {
    const barred = ROWS.flatMap((row, i) => (i % 3 === 0 && i > 0 ? ['---------', row] : [row]))
    expect(puzzleOf(barred.join('\n'))).toBe(PUZZLE)
  })

  it.each([
    ['nothing', '', 'empty'],
    ['blank space', ' \n\t ', 'empty'],
    ['plain words', 'not a sudoku', 'character'],
    ['a letter in the grid', `${PUZZLE.slice(0, 80)}x`, 'character'],
    ['a decimal point run', `${PUZZLE}.`, 'length'],
    ['one cell short', PUZZLE.slice(1), 'length'],
    ['two puzzles', PUZZLE + PUZZLE, 'length'],
    ['a comma list', Array.from(PUZZLE).join(','), 'character'],
    ['a solved grid with a stray ten', `${PUZZLE.slice(0, 40)}10${PUZZLE.slice(40)}`, 'length'],
    ['a rule between cells and no grid', '+---+---+', 'length'],
    ['a huge paste', '1'.repeat(100_000), 'length'],
  ] as const)('refuses %s as %s', (_, text, reason) => {
    expect(parsePuzzleText(text)).toEqual({ ok: false, reason })
  })

  it('refuses a short grid even with a border', () => {
    expect(parsePuzzleText(BOXED.slice(0, -40)).ok).toBe(false)
  })
})

// A seeded generator, which replays a failing case.
function random(seed: number): () => number {
  let state = seed
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return state / 2 ** 32
  }
}

const NOISE = [' ', '\n', '\t', '|', '+', '\r\n', INVISIBLE[1] ?? '', NBSP]
const BLANKS = ['.', '0', '_', '-']

describe('parsePuzzleText on generated text', () => {
  it('reads a puzzle back from any mix of blanks and separators', () => {
    const next = random(7)
    const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]
    for (let round = 0; round < 500; round++) {
      const blank = pick(BLANKS)
      const dressed = Array.from(PUZZLE)
        .map((char) => {
          const cell = char === '.' ? pick(BLANKS) : char
          return next() < 0.3 ? `${cell}${pick(NOISE)}` : cell
        })
        .join('')
      const text = next() < 0.5 ? dressed : dressed.replaceAll(pick(BLANKS), blank)
      const parsed = parsePuzzleText(text)
      if (parsed.ok) expect(parsed.puzzle).toBe(PUZZLE)
    }
  })

  it('never throws and only ever returns 81 cells of 1-9 and dots', () => {
    const next = random(11)
    const alphabet = [...Array.from('0123456789._-|+= \n\r\tx,;'), '５', ...INVISIBLE, '\uD800']
    for (let round = 0; round < 2000; round++) {
      const length = Math.floor(next() * 140)
      const text = Array.from(
        { length },
        () => alphabet[Math.floor(next() * alphabet.length)] ?? '',
      ).join('')
      const parsed = parsePuzzleText(text)
      if (parsed.ok) expect(parsed.puzzle).toMatch(/^[1-9.]{81}$/)
    }
  })

  it('reads its own output back unchanged', () => {
    const next = random(3)
    for (let round = 0; round < 200; round++) {
      const cells = Array.from({ length: 81 }, () =>
        next() < 0.5 ? '.' : String(1 + Math.floor(next() * 9)),
      ).join('')
      expect(puzzleOf(cells)).toBe(cells)
      expect(puzzleOf(cells.replaceAll('.', '0'))).toBe(cells)
      expect(puzzleOf(cells.match(/.{9}/g)?.join('\n') ?? '')).toBe(cells)
    }
  })
})
