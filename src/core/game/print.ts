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

import { valueAt } from '../board'
import type { Digit } from '../digits'
import { CELLS } from '../geometry'
import type { Difficulty } from '../pool'
import { playOf, type State } from './state'

/** A digit or null for each of the 81 cells in reading order, as a printed sheet draws them. */
export interface PrintView {
  readonly difficulty: Difficulty | null
  readonly puzzle: readonly (Digit | null)[]
  /** Null while the solution is unknown. */
  readonly solution: readonly (Digit | null)[] | null
}

export function selectPrintView(state: State): PrintView | null {
  const play = playOf(state.game)
  if (play === null) return null
  const solution = play.solution
  return {
    difficulty: play.difficulty,
    puzzle: CELLS.map((index) => valueAt(play.puzzle, index)),
    solution: solution === null ? null : CELLS.map((index) => valueAt(solution, index)),
  }
}
