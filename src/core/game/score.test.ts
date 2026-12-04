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

import { parseBoard } from '../board'
import type { CellIndex } from '../digits'
import { analyse, analyseSolve, RATED, WEIGHTS } from './score'
import { BACKTRACKING_STEP, type SolveResult, type Step, TECHNIQUES } from './steps'

const at = (n: number) => n as CellIndex
const step = (technique: Step['technique'], placed = 0): Step => ({
  technique,
  placements: Array.from({ length: placed }, (_, k) => ({ index: at(k), digit: 1 })),
  eliminations: [],
  cause: [],
})

describe('WEIGHTS', () => {
  it('pins the points of each technique', () => {
    expect(WEIGHTS).toEqual({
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
    })
  })

  it('weighs every technique but the search, which has no weight to give', () => {
    expect(Object.keys(WEIGHTS).sort()).toEqual(
      TECHNIQUES.filter((technique) => technique !== 'Backtracking').sort(),
    )
    expect(RATED.map((technique) => WEIGHTS[technique])).toEqual(
      RATED.map((technique) => WEIGHTS[technique]).sort((a, b) => a - b),
    )
  })
})

describe('analyse', () => {
  it('counts each technique easiest first and adds the weight of every step', () => {
    const analysis = analyse(
      [step('HiddenSingle'), step('NakedSingle'), step('X-Wing'), step('NakedSingle')],
      true,
    )
    expect(analysis).toEqual({
      counts: [
        { technique: 'NakedSingle', count: 2 },
        { technique: 'HiddenSingle', count: 1 },
        { technique: 'X-Wing', count: 1 },
      ],
      hardest: 'X-Wing',
      score: 2 * 10 + 15 + 32,
      beyondLogic: false,
    })
  })

  it('has no hardest step and no score for a puzzle that needed no step', () => {
    expect(analyse([], true)).toEqual({
      counts: [],
      hardest: null,
      score: 0,
      beyondLogic: false,
    })
  })

  it('flags a puzzle the search finished and scores only its logical steps', () => {
    const analysis = analyse([step('NakedSingle'), BACKTRACKING_STEP], true)
    expect(analysis.beyondLogic).toBe(true)
    expect(analysis.score).toBe(10)
    expect(analysis.counts).toEqual([{ technique: 'NakedSingle', count: 1 }])
  })

  it('flags a puzzle whose steps leave cells open', () => {
    expect(analyse([step('NakedSingle')], false).beyondLogic).toBe(true)
  })
})

describe('analyseSolve', () => {
  const puzzle = parseBoard(`53${'.'.repeat(79)}`)
  const solved = (steps: readonly Step[]): SolveResult => ({
    steps,
    solution: puzzle as NonNullable<typeof puzzle>,
  })

  it('reads a solve that placed every empty cell as logic alone', () => {
    const result = solved([step('NakedSingle', 40), step('HiddenSingle', 39)])
    expect(analyseSolve(puzzle as NonNullable<typeof puzzle>, result).beyondLogic).toBe(false)
  })

  it('reads a solve that left a cell empty as beyond logic', () => {
    const result = solved([step('NakedSingle', 40), step('HiddenSingle', 38)])
    expect(analyseSolve(puzzle as NonNullable<typeof puzzle>, result).beyondLogic).toBe(true)
  })
})
