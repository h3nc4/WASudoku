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

import type { Analysis, Rated } from '../game/score'
import { TECHNIQUE_NAMES } from './techniques'

export interface AnalysisText {
  readonly title: string
  readonly score: string
  readonly scoreBound: string
  readonly hardest: string
  readonly techniques: string
  readonly none: string
  readonly beyondLogic: string
  readonly search: string
  readonly start: string
  readonly about: string
  readonly technique: Readonly<Record<Rated, string>>
}

/** The page's text, which is English until the app has a locale switch. */
export const ANALYSIS: AnalysisText = {
  title: 'Puzzle analysis',
  score: 'Difficulty score',
  scoreBound: 'at least',
  hardest: 'Hardest step',
  techniques: 'Techniques needed',
  none: 'No technique was needed.',
  beyondLogic:
    'Beyond logic. A search finishes this puzzle, so the score counts only the logical steps.',
  search: 'Backtracking search',
  start: 'Start playing',
  about: 'How the score works',
  technique: TECHNIQUE_NAMES,
}

/** Where the solver page explains the score. */
export const SCORE_HREF = '/solver/#score'

export const countLine = (text: AnalysisText, technique: Rated, count: number): string =>
  `${text.technique[technique]} × ${String(count)}`

/** The score as shown, marked as a lower bound for a puzzle beyond logic. */
export const scoreLine = (text: AnalysisText, { score, beyondLogic }: Analysis): string =>
  beyondLogic ? `${text.scoreBound} ${String(score)}` : String(score)

/** The hardest step as shown, which is the search for a puzzle beyond logic. */
export const hardestLine = (text: AnalysisText, { hardest, beyondLogic }: Analysis): string => {
  if (beyondLogic) return text.search
  return hardest === null ? text.none : text.technique[hardest]
}
