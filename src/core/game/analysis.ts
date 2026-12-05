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

import { type Board, boardToString } from '../board'
import { type Effect, type Outcome, stay } from './effects'
import type { Analysis } from './score'
import { playOf, type State } from './state'

/** The request that analyses a puzzle, or none while its reading is already held. */
export function analyseEffects(state: State, puzzle: Board): Effect[] {
  const text = boardToString(puzzle)
  return state.reading?.puzzle === text ? [] : [{ kind: 'analyse', puzzle: text }]
}

/** Keeps the reading of the puzzle in play, and drops one for a puzzle the player left. */
export function onAnalysed(state: State, puzzle: string, analysis: Analysis): Outcome {
  const { game } = state
  const play = playOf(game)
  if (play === null || boardToString(play.puzzle) !== puzzle || state.reading?.puzzle === puzzle) {
    return stay(state)
  }
  // Only a grid the player typed in waits behind a dialog, never one from a link, a paste or an import.
  const own = game.mode === 'playing' && game.play.difficulty === null && state.arrived !== puzzle
  const reading = { puzzle, analysis, seen: !own }
  if (!own) return stay({ ...state, reading })
  const input = { ...state.input, selected: null, highlight: null }
  return stay({ ...state, reading, game: { ...game, paused: true }, input })
}

export function onDismissAnalysis(state: State): Outcome {
  const { game, reading } = state
  if (reading === null || reading.seen) return stay(state)
  const resumed = game.mode === 'playing' && game.paused ? { ...game, paused: false } : game
  return stay({ ...state, reading: { ...reading, seen: true }, game: resumed })
}
