/*
 * Copyright (C) 2025-2026  Henrique Almeida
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

import type { CellIndex, Digit } from '../digits'
import { maskOf } from '../digits'
import { BACKTRACKING_STEP, type Step, type Technique, TECHNIQUES } from '../game/steps'
import {
  explainHint,
  explainPosition,
  explainStep,
  solvedInText,
  traceText,
  WALKTHROUGH_START,
} from './techniques'

const at = (index: number) => index as CellIndex
const empty = (technique: Technique): Step => ({ ...BACKTRACKING_STEP, technique })

const single: Step = {
  technique: 'NakedSingle',
  placements: [{ index: at(0), digit: 5 }],
  eliminations: [{ index: at(1), digit: 5 }],
  cause: [],
}

const pointing = (cells: number[]): Step => ({
  technique: 'PointingPair',
  placements: [],
  eliminations: [{ index: at(60), digit: 3 }],
  cause: cells.map((index) => ({ index: at(index), role: 0, candidates: maskOf([3]) })),
})

describe('step text', () => {
  it.each(TECHNIQUES.filter((t) => t !== 'Backtracking'))(
    'names %s alone when the step lacks the cells its sentence needs',
    (technique) => {
      expect(explainStep(empty(technique))).toMatch(/^[\w -]+\.$/)
    },
  )

  it('names a wing alone when one pincer is missing', () => {
    const wing: Step = {
      technique: 'XY-Wing',
      placements: [],
      eliminations: [{ index: at(4), digit: 2 }],
      cause: [{ index: at(0), role: 0, candidates: maskOf([1, 2]) }],
    }
    expect(explainStep(wing)).toBe('XY-Wing.')
  })

  it.each([
    ['NakedQuad', 'can only contain 1, 2, 3 or 4. So 1, 2, 3 and 4 are removed'],
    ['HiddenQuad', 'only appear in cells'],
  ] as const)('reads the four cells of a %s', (technique, text) => {
    const quad: Step = {
      technique,
      placements: [],
      eliminations: [{ index: at(5), digit: 1 }],
      cause: [0, 1, 2, 3].map((index) => ({
        index: at(index),
        role: 0,
        candidates: maskOf([1, 2, 3, 4]),
      })),
    }
    expect(explainStep(quad)).toContain(text)
    expect(explainStep(quad)).toContain('R1C1, R1C2, R1C3 and R1C4')
  })

  it('names a box-line pattern alone when its cause holds no digit', () => {
    expect(
      explainStep({ ...pointing([0, 1]), cause: [{ index: at(0), role: 0, candidates: 0 }] }),
    ).toBe('Pointing Pair.')
  })

  it('names the column of a vertical pattern and the row otherwise', () => {
    expect(explainStep(pointing([0, 9]))).toContain('which lie in column 1')
    expect(explainStep(pointing([0, 1]))).toContain('which lie in row 1')
    expect(explainStep(pointing([0]))).toContain('which lie in row 1')
  })

  it('needs no unique rectangle elimination to stay silent on a missing cause', () => {
    const rectangle: Step = { ...empty('UniqueRectangleType1'), eliminations: single.eliminations }
    expect(explainStep(rectangle)).toBe('Unique Rectangle Type 1.')
  })

  it('reads an ALS-XZ off its roles, with the restricted digit from its role 3 cells', () => {
    const alsXz: Step = {
      technique: 'ALS-XZ',
      placements: [],
      eliminations: [{ index: at(40), digit: 8 }],
      cause: [
        { index: at(0), role: 3, candidates: maskOf([2]) },
        { index: at(1), role: 1, candidates: maskOf([2, 8]) },
        { index: at(10), role: 2, candidates: maskOf([2, 8]) },
      ],
    }
    expect(explainStep(alsXz)).toBe(
      'Cells R1C1, R1C2 and R2C2 form two almost locked sets, each holding one more candidate than it has cells. Every 2 in one set sees every 2 in the other, so at most one set holds 2. The other set has none, which forces 8 into it. So 8 is removed from any cell that sees all the 8 candidates of both sets.',
    )
    expect(explainStep({ ...alsXz, cause: alsXz.cause.slice(1) })).toBe('ALS-XZ.')
  })

  it('reads an Empty Rectangle in a column and in a row', () => {
    const rectangle = (cells: number[], struck: number): Step => ({
      technique: 'EmptyRectangle',
      placements: [],
      eliminations: [{ index: at(struck), digit: 1 }],
      cause: cells.map((index) => ({ index: at(index), role: 0, candidates: maskOf([1]) })),
    })
    expect(explainStep(rectangle([9, 19, 14, 59], 55))).toBe(
      'In box 1, the candidate 1 only appears in R2C1 and R3C2, which fit in one row and one column. R2C6 and R7C6 are the only two places for 1 in their line. If R7C6 is 1, it sees R7C2. If R2C6 is, the box can only place 1 in column 2, which sees R7C2. So 1 is removed from R7C2.',
    )
    expect(explainStep(rectangle([1, 11, 46, 51], 15))).toContain(
      'the box can only place 1 in row 2, which sees R2C7',
    )
  })

  it('names an Empty Rectangle alone when its cells or strike are missing', () => {
    const cells = [9, 19, 14, 59].map((index) => ({
      index: at(index),
      role: 0,
      candidates: maskOf([1]),
    }))
    const rectangle: Step = {
      technique: 'EmptyRectangle',
      placements: [],
      eliminations: [{ index: at(55), digit: 1 }],
      cause: cells,
    }
    expect(explainStep({ ...rectangle, eliminations: [] })).toBe('Empty Rectangle.')
    expect(explainStep({ ...rectangle, cause: cells.slice(2) })).toBe('Empty Rectangle.')
    expect(explainStep({ ...rectangle, cause: cells.slice(3) })).toBe('Empty Rectangle.')
  })

  it('reads a W-Wing whose pair holds only the struck digit', () => {
    const wWing: Step = {
      technique: 'W-Wing',
      placements: [],
      eliminations: [{ index: at(2), digit: 4 }],
      cause: [{ index: at(0), role: 0, candidates: maskOf([4]) }],
    }
    expect(explainStep(wWing)).toBe(
      'Two cells hold only 4 but do not see each other. A strong link connects them, which forces one of the two cells to be 4. So 4 is removed from any cell that sees both.',
    )
    const order = (digits: Digit[]) =>
      explainStep({ ...wWing, cause: [{ index: at(0), role: 0, candidates: maskOf(digits) }] })
    expect(order([9, 4])).toBe(order([4, 9]))
    expect(explainStep({ ...wWing, cause: [] })).toContain('A strong link connects them')
  })

  it('reads an XY-Chain from its cells in order and the digit it strikes', () => {
    const chain: Step = {
      technique: 'XY-Chain',
      placements: [],
      eliminations: [{ index: at(34), digit: 5 }],
      cause: [29, 45, 36, 43].map((index, position) => ({
        index: at(index),
        role: 1 + (position % 2),
        candidates: maskOf([3, 5]),
      })),
    }
    expect(explainStep(chain)).toBe(
      'Cells R4C3, R6C1, R5C1 and R5C8, in that order, form a chain of cells with two candidates, each sharing a digit with the next. If the first cell is not 5, every cell in turn takes its other digit and the last cell becomes 5. So one end is 5, and 5 is removed from any cell that sees both ends.',
    )
    expect(explainStep({ ...chain, cause: [] })).toBe('XY-Chain.')
  })
})

describe('simple colouring text', () => {
  const colouring = (roles: number[], struck: number[]): Step => ({
    technique: 'SimpleColouring',
    placements: [],
    eliminations: struck.map((index) => ({ index: at(index), digit: 4 })),
    cause: roles.map((role, index) => ({ index: at(index), role, candidates: maskOf([4]) })),
  })

  it('names the colour that sees itself, and strikes the digit from all of it', () => {
    const text = explainStep(colouring([1, 2, 2, 1], [1, 2]))
    expect(text).toContain('alternating blue and purple')
    expect(text).toContain('Two purple cells see each other')
    expect(text).toContain('So 4 is removed from every purple cell.')
    expect(explainStep(colouring([1, 2, 2, 1], [0]))).toContain('every blue cell')
  })

  it('names the cell that sees both colours', () => {
    const text = explainStep(colouring([1, 2, 1, 2, 3], [4]))
    expect(text).toContain('R1C5 sees both colours')
    expect(text).toContain('So 4 is removed from R1C5.')
  })

  it('names the technique alone when no colour is known', () => {
    expect(explainStep(colouring([1, 2], [7]))).toBe('Simple Colouring.')
    expect(explainStep(colouring([], []))).toBe('Simple Colouring.')
  })
})

describe('x-chain text', () => {
  const chain = (cells: number[], struck: number[]): Step => ({
    technique: 'XChain',
    placements: [],
    eliminations: struck.map((index) => ({ index: at(index), digit: 7 })),
    cause: cells.map((index, place) => ({
      index: at(index),
      role: (place % 2) + 1,
      candidates: maskOf([7]),
    })),
  })

  it('names the chain, its two ends and the cell that sees both', () => {
    const text = explainStep(chain([0, 1, 10, 11, 20, 21], [30]))
    expect(text).toContain('The cells R1C1, R1C2, R2C2, R2C3, R3C3 and R3C4 form a chain for 7.')
    expect(text).toContain('If R1C1 is not 7, the links force R3C4 to be 7.')
    expect(text).toContain('7 is removed from R4C4.')
  })

  it('names the technique alone when the step lacks a chain or a strike', () => {
    expect(explainStep(chain([], [30]))).toBe('X-Chain.')
    expect(explainStep(chain([0, 1], []))).toBe('X-Chain.')
  })
})

describe('rectangle text', () => {
  const rectangle = (technique: Technique, digit: Digit, roof: Digit[]): Step => ({
    technique,
    placements: [],
    eliminations: [{ index: at(56), digit }],
    cause: [
      { index: at(33), role: 0, candidates: maskOf([4, 9]) },
      { index: at(35), role: 0, candidates: maskOf([4, 9]) },
      { index: at(60), role: 0, candidates: maskOf(roof) },
      { index: at(62), role: 0, candidates: maskOf(roof) },
    ],
  })

  it('reads a Type 2 rectangle by its extra digit', () => {
    expect(explainStep(rectangle('UniqueRectangleType2', 2, [2, 4, 9]))).toBe(
      'Cells R4C7 and R4C9 hold only 4 and 9. Cells R7C7 and R7C9 hold 4 and 9 and 2. If neither of them were 2, the four cells could swap 4 and 9 and the puzzle would have two solutions. So one of them is 2, and 2 is removed from any cell that sees both.',
    )
  })

  it('reads a Type 4 rectangle by the digit it strikes, whichever way the pair runs', () => {
    const text = explainStep(rectangle('UniqueRectangleType4', 9, [4, 9]))
    expect(text).toContain('In a unit shared by R7C7 and R7C9, 4 fits nowhere else')
    expect(text).toContain('So 9 is removed from both.')
    expect(explainStep(rectangle('UniqueRectangleType4', 4, [4, 9]))).toContain('So 4 is removed')
    expect(explainStep({ ...rectangle('UniqueRectangleType4', 4, [4]), cause: [] })).toBe(
      'Unique Rectangle Type 4.',
    )
  })

  it('names a rectangle alone when its cause lacks a roof or a struck digit', () => {
    const type2 = rectangle('UniqueRectangleType2', 2, [2, 4, 9])
    expect(explainStep({ ...type2, cause: type2.cause.slice(0, 3) })).toBe(
      'Unique Rectangle Type 2.',
    )
    expect(explainStep({ ...type2, eliminations: [] })).toBe('Unique Rectangle Type 2.')
  })

  it('reads a Hidden Unique Rectangle from its corner and the two link ends', () => {
    const hidden: Step = {
      technique: 'HiddenUniqueRectangle',
      placements: [],
      eliminations: [{ index: at(17), digit: 9 }],
      cause: [
        { index: at(79), role: 0, candidates: maskOf([6, 9]) },
        { index: at(16), role: 0, candidates: maskOf([6]) },
        { index: at(80), role: 0, candidates: maskOf([6]) },
      ],
    }
    expect(explainStep(hidden)).toBe(
      'Cell R9C8 holds only 6 and 9. In the row and the column of cell R2C9, 6 has only two places, and R2C8 and R9C9 are the other ends. If R2C9 were 9, both ends would be 6, and the four cells could swap 6 and 9, giving two solutions. So 9 is removed from R2C9.',
    )
    expect(explainStep({ ...hidden, cause: hidden.cause.slice(0, 2) })).toBe(
      'Hidden Unique Rectangle.',
    )
  })

  it('reads a pair that holds only the struck digit as that digit twice', () => {
    const lone = rectangle('UniqueRectangleType4', 9, [9])
    const cause = lone.cause.map((cell) => ({ ...cell, candidates: maskOf([9]) }))
    expect(explainStep({ ...lone, cause })).toContain('Cells R4C7 and R4C9 hold only 9 and 9.')
    const corner = { index: at(79), role: 0, candidates: maskOf([9]) }
    const link = { index: at(16), role: 0, candidates: maskOf([6]) }
    const hidden: Step = {
      technique: 'HiddenUniqueRectangle',
      placements: [],
      eliminations: [{ index: at(17), digit: 9 }],
      cause: [corner, link, { ...link, index: at(80) }],
    }
    expect(explainStep(hidden)).toContain('Cell R9C8 holds only 9 and 9.')
  })
})

describe('trace text', () => {
  it('points at the placement with its digit, or without it for a hint', () => {
    expect(traceText(single)).toEqual({ where: 'R1C1 = 5', label: 'Naked Single' })
    expect(traceText(single, false)).toEqual({ where: 'R1C1', label: 'Naked Single' })
  })

  it('points at the pattern, then at the struck cells, then nowhere', () => {
    expect(traceText(pointing([0, 1, 2])).where).toBe('R1C1 +2')
    expect(traceText({ ...pointing([]), cause: [] }).where).toBe('R7C7')
    expect(traceText(BACKTRACKING_STEP)).toEqual({ where: '', label: 'Backtracking' })
  })
})

describe('walkthrough text', () => {
  it('explains the position on the board, 0 being the puzzle as given', () => {
    expect(explainPosition([single], 0)).toBe(WALKTHROUGH_START)
    expect(explainPosition([single], 1)).toBe(explainStep(single))
    expect(explainPosition([single], 2)).toBe(WALKTHROUGH_START)
  })

  it('counts the steps in the plural form', () => {
    expect(solvedInText(1)).toBe('Solved in 1 step')
    expect(solvedInText(3)).toBe('Solved in 3 steps')
  })
})

describe('hint text', () => {
  it('points at a wrong digit without naming the right one', () => {
    expect(explainHint({ kind: 'mistake', index: at(2) })).toBe(
      'Cell R1C3 does not match the solution. Erase it before looking further.',
    )
  })

  it('gives the digit of a cell when logic is stuck', () => {
    expect(explainHint({ kind: 'reveal', index: at(80), digit: 7 })).toBe(
      'No logical technique applies here. Cell R9C9 is 7.',
    )
  })

  it('explains a step as the walkthrough does', () => {
    expect(explainHint({ kind: 'step', step: single, stage: 'move' })).toBe(explainStep(single))
  })

  it('names the technique first and points at the pattern second', () => {
    expect(explainHint({ kind: 'step', step: single, stage: 'technique' })).toBe(
      'Look for Naked Single. Press Hint again to see where.',
    )
    expect(explainHint({ kind: 'step', step: single, stage: 'pattern' })).toBe(
      'The highlighted cells hold the pattern. Press Hint again to see the move.',
    )
  })
})
