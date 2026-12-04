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

import type { Difficulty } from '../pool'

export interface PrintText {
  readonly print: string
  readonly printSolution: string
  readonly puzzle: string
  readonly solution: string
  readonly custom: string
  readonly difficulties: Readonly<Record<Difficulty, string>>
}

export const PRINT_TEXT: PrintText = {
  print: 'Print puzzle',
  printSolution: 'Print puzzle and solution',
  puzzle: 'Puzzle',
  solution: 'Solution',
  custom: 'Custom',
  difficulties: {
    easy: 'Easy',
    medium: 'Medium',
    hard: 'Hard',
    expert: 'Expert',
    extreme: 'Extreme',
  },
}
