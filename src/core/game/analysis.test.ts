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

import { type Board, parseBoard } from '../board'
import type { CellIndex, Digit } from '../digits'
import { EMPTY_POOL } from '../pool'
import type { Effect } from './effects'
import type { Event } from './events'
import { analyseSolve } from './score'
import { selectCustomAnalysis, selectWinAnalysis } from './selectors'
import { INITIAL_STATE, type State } from './state'
import type { SolveResult, Step } from './steps'
import { update } from './update'

const PUZZLE = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79'
const SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179'
const EDITED = `534${PUZZLE.slice(3)}`
const NEAR = `.${SOLUTION.slice(1)}`
const T0 = 1_000_000

const board = (text: string) => parseBoard(text) as Board

function run(state: State, events: readonly Event[]): { state: State; effects: Effect[] } {
  const effects: Effect[] = []
  let current = state
  for (const event of events) {
    const out = update(current, event, T0)
    current = out.state
    effects.push(...out.effects)
  }
  return { state: current, effects }
}

/** A solve whose one step places every open cell of `puzzle`, as a naked single each. */
function solveOf(puzzle: string): SolveResult {
  const steps: Step[] = Array.from(puzzle).flatMap((char, index) =>
    char === '.'
      ? [
          {
            technique: 'NakedSingle' as const,
            placements: [{ index: index as CellIndex, digit: Number(SOLUTION[index]) as Digit }],
            eliminations: [],
            cause: [],
          },
        ]
      : [],
  )
  return { steps, solution: board(SOLUTION) }
}

const pool = (puzzle: string): State => ({
  ...INITIAL_STATE,
  pool: { ...EMPTY_POOL, easy: [{ puzzleString: puzzle, solutionString: SOLUTION }] },
})

/** The events that type a puzzle into the entering grid, one given at a time. */
const typing = (puzzle: string): Event[] =>
  Array.from(puzzle).flatMap((char, index): Event[] =>
    char === '.'
      ? []
      : [
          { type: 'select', index: index as CellIndex },
          { type: 'digit', digit: Number(char) as Digit },
        ],
  )

const validate: Event[] = [
  { type: 'validate' },
  { type: 'validated', id: 1, verdict: { kind: 'unique', solution: board(SOLUTION) } },
]

/** A custom puzzle the player typed in and just validated, its analysis requested and not yet answered. */
const validated = (puzzle = PUZZLE) =>
  run(INITIAL_STATE, [{ type: 'enterCustom' }, ...typing(puzzle), ...validate])

const analysed = (puzzle = PUZZLE): Event => ({
  type: 'analysed',
  puzzle,
  analysis: analyseSolve(board(puzzle), solveOf(puzzle)),
})

describe('the analysis of a puzzle', () => {
  it('asks for one when a typed-in puzzle validates, and pauses the game once it arrives', () => {
    const asked = validated()
    expect(asked.effects).toContainEqual({ kind: 'analyse', puzzle: PUZZLE })
    expect(selectCustomAnalysis(asked.state)).toBeNull()
    const read = run(asked.state, [analysed()]).state
    expect(selectCustomAnalysis(read)?.score).toBe(10 * 51)
    expect(read.game).toMatchObject({ mode: 'playing', paused: true })
  })

  it('resumes the game and hides the dialog once it is dismissed', () => {
    const read = run(validated().state, [analysed(), { type: 'dismissAnalysis' }]).state
    expect(read.game).toMatchObject({ mode: 'playing', paused: false })
    expect(selectCustomAnalysis(read)).toBeNull()
    expect(run(read, [{ type: 'dismissAnalysis' }]).state).toBe(read)
  })

  it('asks for one when a game is won, and shows it on the win dialog', () => {
    const start = run(pool(NEAR), [
      { type: 'newGame', difficulty: 'easy' },
      { type: 'select', index: 0 as CellIndex },
    ])
    const won = run(start.state, [{ type: 'digit', digit: 5 }])
    expect(won.state.game.mode).toBe('won')
    expect(won.effects).toContainEqual({ kind: 'analyse', puzzle: NEAR })
    expect(selectWinAnalysis(won.state)).toBeNull()
    const read = run(won.state, [analysed(NEAR)]).state
    expect(selectWinAnalysis(read)).toMatchObject({ score: 10, beyondLogic: false })
    expect(run(read, [{ type: 'newGame', difficulty: 'easy' }]).effects).not.toContainEqual(
      expect.objectContaining({ kind: 'analyse' }),
    )
  })

  it('dismisses the reading shown on the win dialog without touching the game', () => {
    const won = run(pool(NEAR), [
      { type: 'newGame', difficulty: 'easy' },
      { type: 'select', index: 0 as CellIndex },
      { type: 'digit', digit: 5 },
      analysed(NEAR),
      { type: 'dismissAnalysis' },
    ]).state
    expect(won.game.mode).toBe('won')
    expect(won.reading?.seen).toBe(true)
  })

  it('keeps a reading it already holds when the puzzle is won', () => {
    const typed = run(validated(NEAR).state, [
      analysed(NEAR),
      { type: 'dismissAnalysis' },
      { type: 'select', index: 0 as CellIndex },
    ]).state
    const won = run(typed, [{ type: 'digit', digit: 5 }])
    expect(won.state.game.mode).toBe('won')
    expect(won.effects).not.toContainEqual(expect.objectContaining({ kind: 'analyse' }))
    expect(selectWinAnalysis(won.state)).not.toBeNull()
  })

  it('ignores a reading with no game, one it already holds and a dismissal of none', () => {
    expect(update(INITIAL_STATE, analysed(), T0).state).toBe(INITIAL_STATE)
    expect(update(INITIAL_STATE, { type: 'dismissAnalysis' }, T0).state).toBe(INITIAL_STATE)
    const read = run(validated().state, [analysed()]).state
    expect(update(read, analysed(), T0).state).toBe(read)
  })

  it('replaces the reading of an earlier puzzle, and dismisses one with no pause to undo', () => {
    const first = run(pool(PUZZLE), [{ type: 'newGame', difficulty: 'easy' }, analysed()]).state
    const second = run({ ...first, pool: pool(NEAR).pool }, [
      { type: 'newGame', difficulty: 'easy' },
      analysed(NEAR),
    ]).state
    expect(second.reading).toMatchObject({ puzzle: NEAR, seen: true })
    const left = run({ ...validated().state, pool: pool(NEAR).pool }, [
      analysed(),
      { type: 'newGame', difficulty: 'easy' },
      { type: 'dismissAnalysis' },
    ]).state
    expect(left.reading?.seen).toBe(true)
    expect(left.game).toMatchObject({ mode: 'playing', paused: false })
  })

  it('drops a reading of a puzzle the player has left', () => {
    const state = run(pool(PUZZLE), [{ type: 'newGame', difficulty: 'easy' }]).state
    expect(run(state, [analysed(NEAR)]).state.reading).toBeNull()
  })

  it.each([
    ['a pasted puzzle', [{ type: 'enterCustom' }, { type: 'paste', text: PUZZLE }, ...validate]],
    [
      'a shared link that was accepted',
      [
        { type: 'opened', search: `?p=${PUZZLE}`, href: 'https://a.test/' },
        { type: 'acceptOffer' },
        { type: 'validated', id: 1, verdict: { kind: 'unique', solution: board(SOLUTION) } },
      ],
    ],
  ] satisfies [string, Event[]][])('never opens or pauses for %s', (_, events) => {
    const read = run(INITIAL_STATE, [...events, analysed()]).state
    expect(read.game).toMatchObject({ mode: 'playing', paused: false })
    expect(read.reading?.seen).toBe(true)
    expect(selectCustomAnalysis(read)).toBeNull()
  })

  it('treats a pasted puzzle the player then edited as their own', () => {
    const edited = run(INITIAL_STATE, [
      { type: 'enterCustom' },
      { type: 'paste', text: PUZZLE },
      { type: 'select', index: 2 as CellIndex },
      { type: 'digit', digit: 4 },
      ...validate,
      analysed(EDITED),
    ]).state
    expect(selectCustomAnalysis(edited)).not.toBeNull()
  })

  it('forgets an arrived puzzle once another game starts', () => {
    const pasted = run(INITIAL_STATE, [{ type: 'enterCustom' }, { type: 'paste', text: PUZZLE }])
    expect(pasted.state.arrived).toBe(PUZZLE)
    expect(run(pasted.state, [{ type: 'enterCustom' }]).state.arrived).toBeNull()
  })
})
