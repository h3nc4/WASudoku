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

import { analyse } from '../game/score'
import type { Step } from '../game/steps'
import { ANALYSIS, countLine, hardestLine, scoreLine } from './analysis'

const single: Step = { technique: 'NakedSingle', placements: [], eliminations: [], cause: [] }

describe('the lines', () => {
  it('prints a count, a plain score and the hardest technique', () => {
    const analysis = analyse([single, single], true)
    expect(countLine(ANALYSIS, 'NakedSingle', 2)).toBe('Naked Single × 2')
    expect(scoreLine(ANALYSIS, analysis)).toBe('20')
    expect(hardestLine(ANALYSIS, analysis)).toBe('Naked Single')
    expect(hardestLine(ANALYSIS, analyse([], true))).toBe(ANALYSIS.none)
  })

  it('marks the score of a puzzle beyond logic as a lower bound and names the search as hardest', () => {
    const analysis = analyse([single], false)
    expect(scoreLine(ANALYSIS, analysis)).toBe('at least 10')
    expect(hardestLine(ANALYSIS, analysis)).toBe('Backtracking search')
  })
})
