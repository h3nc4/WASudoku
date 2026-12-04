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

import { type Board, valueAt } from '../board'
import { CELLS } from '../geometry'
import { type SolveResult, type Step, type Technique, TECHNIQUES } from './steps'

/** A technique with a weight, which is every one but the search that logic hands over to. */
export type Rated = Exclude<Technique, 'Backtracking'>

/** Points a step costs, Sudoku Explainer's rating times ten. Singles keep the solver's own order. */
export const WEIGHTS: Readonly<Record<Rated, number>> = {
  NakedSingle: 10,
  HiddenSingle: 15,
  PointingPair: 26,
  PointingTriple: 28,
  ClaimingCandidate: 28,
  NakedPair: 30,
  'X-Wing': 32,
  HiddenPair: 34,
  NakedTriple: 36,
  Swordfish: 38,
  HiddenTriple: 40,
  Skyscraper: 40,
  TwoStringKite: 41,
  'XY-Wing': 42,
  'XYZ-Wing': 44,
  'W-Wing': 44,
  UniqueRectangleType1: 45,
  Jellyfish: 52,
  FinnedXWing: 34,
  SashimiXWing: 35,
  FinnedSwordfish: 40,
  SashimiSwordfish: 41,
  SimpleColouring: 43,
  EmptyRectangle: 46,
  UniqueRectangleType2: 45,
  UniqueRectangleType4: 45,
  HiddenUniqueRectangle: 46,
  'XY-Chain': 48,
  NakedQuad: 50,
  HiddenQuad: 54,
  'ALS-XZ': 55,
  XChain: 60,
}

const isRated = (technique: Technique): technique is Rated => technique !== 'Backtracking'

export interface TechniqueCount {
  readonly technique: Rated
  readonly count: number
}

/** What a puzzle's logical steps say about it. */
export interface Analysis {
  /** Every technique used, easiest first. */
  readonly counts: readonly TechniqueCount[]
  /** The costliest technique used, or null when no step ran. */
  readonly hardest: Rated | null
  /** The sum of the weights of every step. A lower bound while `beyondLogic` holds. */
  readonly score: number
  /** Logic left cells open, so a search finished the puzzle and its cost is not in the score. */
  readonly beyondLogic: boolean
}

export const RATED: readonly Rated[] = TECHNIQUES.filter(isRated).sort(
  (a, b) => WEIGHTS[a] - WEIGHTS[b],
)

/** Tallies steps into an analysis. A Backtracking step counts only as the flag, as it has no weight. */
export function analyse(steps: readonly Step[], solvedByLogic: boolean): Analysis {
  const used = new Map<Rated, number>()
  let beyondLogic = !solvedByLogic
  for (const { technique } of steps) {
    if (isRated(technique)) used.set(technique, (used.get(technique) ?? 0) + 1)
    else beyondLogic = true
  }
  const counts = RATED.flatMap((technique) => {
    const count = used.get(technique) ?? 0
    return count > 0 ? [{ technique, count }] : []
  })
  const score = counts.reduce((sum, { technique, count }) => sum + WEIGHTS[technique] * count, 0)
  return { counts, hardest: counts.at(-1)?.technique ?? null, score, beyondLogic }
}

/** The analysis of a solve of `puzzle`, which is beyond logic when its steps leave a cell open. */
export function analyseSolve(puzzle: Board, { steps }: SolveResult): Analysis {
  const open = CELLS.filter((index) => valueAt(puzzle, index) === null).length
  const placed = steps.reduce((sum, step) => sum + step.placements.length, 0)
  return analyse(steps, placed >= open)
}
