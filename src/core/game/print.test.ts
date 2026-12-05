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

import { PUZZLE, SOLUTION } from '../../../e2e/saves'
import { parseBoard } from '../board'
import { startHistory } from '../history'
import { selectPrintView } from './print'
import { INITIAL_STATE, newPlay } from './state'

const read = (text: string) => Array.from(text, (char) => (char === '0' ? null : Number(char)))
const puzzle = parseBoard(PUZZLE)!
const playing = (solution: string | null) => ({
  ...INITIAL_STATE,
  game: {
    mode: 'playing' as const,
    play: newPlay(
      puzzle,
      startHistory(puzzle),
      solution === null ? null : parseBoard(solution),
      'hard',
    ),
    paused: false,
    hint: null,
  },
})

describe('selectPrintView', () => {
  it('is nothing until a puzzle is in play', () => {
    expect(selectPrintView(INITIAL_STATE)).toBeNull()
  })

  it('reads the givens and the solution off the play', () => {
    expect(selectPrintView(playing(SOLUTION))).toEqual({
      difficulty: 'hard',
      puzzle: read(PUZZLE),
      solution: read(SOLUTION),
    })
  })

  it('has no solution while it is unknown', () => {
    expect(selectPrintView(playing(null))?.solution).toBeNull()
  })
})
