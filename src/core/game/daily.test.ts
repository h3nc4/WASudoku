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
import { readGame, readMetrics, STORAGE_KEYS } from '../codec/storage'
import type { CellIndex } from '../digits'
import { EMPTY_POOL } from '../pool'
import type { Effect } from './effects'
import type { Event } from './events'
import { serialize } from './persist'
import { selectGenerating, selectGeneratingDaily, selectWin, selectWinRecord } from './selectors'
import { INITIAL_STATE, type Play, playOf, type State } from './state'
import { update } from './update'

const PUZZLE = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79'
const SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179'
const NEAR = `.${SOLUTION.slice(1)}`
const T0 = 1_000_000
const DAY = '2026-12-03'

function run(state: State, events: readonly Event[], now = T0) {
  const effects: Effect[] = []
  let current = state
  for (const event of events) {
    const out = update(current, event, now)
    current = out.state
    effects.push(...out.effects)
  }
  return { state: current, effects }
}

const started = (puzzle = PUZZLE): State =>
  run(
    {
      ...INITIAL_STATE,
      pool: { ...EMPTY_POOL, easy: [{ puzzleString: puzzle, solutionString: SOLUTION }] },
    },
    [{ type: 'newGame', difficulty: 'easy' }],
  ).state

const play = (state: State): Play => playOf(state.game) as Play

const generated = (state: State, puzzle = PUZZLE) => {
  const id = state.pending?.id ?? 0
  return update(
    state,
    { type: 'generated', id, puzzle: { puzzleString: puzzle, solutionString: SOLUTION } },
    T0,
  )
}

describe('the daily puzzle', () => {
  it('asks the generator for the seed of the day, pinned, and keeps the game until it answers', () => {
    const out = update(INITIAL_STATE, { type: 'daily', day: DAY }, T0)
    expect(out.effects).toEqual([
      { kind: 'solver', id: 1, task: { kind: 'generate', difficulty: 'hard', seed: 20261203 } },
    ])
    expect(out.state.game.mode).toBe('selecting')
    expect(out.state.pending).toEqual({ id: 1, task: 'generate', difficulty: 'hard', daily: DAY })
    expect(selectGeneratingDaily(out.state)).toBe(true)
    expect(selectGenerating(out.state)).toBeNull()
  })

  it('leaves the pool alone, even when it holds the difficulty', () => {
    const state = {
      ...INITIAL_STATE,
      pool: { ...EMPTY_POOL, hard: [{ puzzleString: PUZZLE, solutionString: SOLUTION }] },
    }
    const out = update(state, { type: 'daily', day: DAY }, T0)
    expect(out.state.pool).toBe(state.pool)
    expect(out.state.pending?.task).toBe('generate')
  })

  it('refuses a day that is not one', () => {
    expect(update(INITIAL_STATE, { type: 'daily', day: '2026-02-30' }, T0)).toEqual({
      state: INITIAL_STATE,
      effects: [],
    })
  })

  it('plays what the generator returns as that day, and says so in the save', () => {
    const asked = update(INITIAL_STATE, { type: 'daily', day: DAY }, T0).state
    const out = generated(asked)
    expect(out.state.game.mode).toBe('playing')
    expect(play(out.state).daily).toBe(DAY)
    expect(play(out.state).difficulty).toBe('hard')
    const saved = readGame(serialize(out.state, STORAGE_KEYS.GAME, T0))
    expect(saved).toMatchObject({ status: 'ok', value: { daily: DAY, difficulty: 'hard' } })
  })

  it('is no daily when the puzzle came from a plain request', () => {
    const asked = update(INITIAL_STATE, { type: 'newGame', difficulty: 'easy' }, T0).state
    expect(play(generated(asked).state).daily).toBeNull()
  })

  it('resumes a saved daily with its hints', () => {
    const first = run(
      generated(update(INITIAL_STATE, { type: 'daily', day: DAY }, T0).state).state,
      [{ type: 'hint' }],
    ).state
    const text = serialize(first, STORAGE_KEYS.GAME, T0)
    const metrics = serialize(first, STORAGE_KEYS.METRICS, T0)
    const loaded = update(
      INITIAL_STATE,
      {
        type: 'loaded',
        slices: {
          game: readGame(text),
          metrics: readMetrics(metrics),
          pool: { status: 'absent' },
        },
      },
      T0,
    ).state
    expect(play(loaded)).toMatchObject({ daily: DAY, hints: 1 })
  })
})

describe('counting hints', () => {
  it('counts a hint asked for, and no more while its answer is awaited', () => {
    const once = run(started(), [{ type: 'hint' }]).state
    expect(play(once).hints).toBe(1)
    expect(run(once, [{ type: 'hint' }]).state).toBe(once)
  })

  it('counts a staged hint once however many presses reach its move', () => {
    const asked = run(started(), [{ type: 'hint' }]).state
    const id = asked.pending?.id ?? 0
    const step = {
      technique: 'NakedSingle' as const,
      cause: [{ index: 0 as CellIndex, role: 0, candidates: 0 }],
      placements: [{ index: 2 as CellIndex, digit: 4 as const }],
      eliminations: [],
    }
    const shown = run(asked, [
      { type: 'solved', id, result: { steps: [step], solution: parseBoard(SOLUTION) as Board } },
    ]).state
    expect(play(shown).hints).toBe(1)
    const staged = run(shown, [{ type: 'hint' }, { type: 'hint' }, { type: 'hint' }]).state
    expect(playOf(staged.game)).toMatchObject({ hints: 1 })
    expect(staged.game).toMatchObject({ hint: { stage: 'move' } })
    const next = run(staged, [{ type: 'dismissHint' }, { type: 'hint' }]).state
    expect(play(next).hints).toBe(2)
  })

  it('counts nothing outside play', () => {
    expect(run(INITIAL_STATE, [{ type: 'hint' }]).state).toBe(INITIAL_STATE)
  })

  it('counts a hint that points at a mistake, which asks no solver', () => {
    const wrong = run(started(), [
      { type: 'select', index: 2 as CellIndex },
      { type: 'digit', digit: 1 },
    ]).state
    const out = run(wrong, [{ type: 'hint' }])
    expect(play(out.state).hints).toBe(1)
    expect(out.effects.some((effect) => effect.kind === 'solver')).toBe(false)
  })

  it('writes the hints with the metrics once there is one', () => {
    expect(serialize(started(), STORAGE_KEYS.METRICS, T0)).toBe('{"timer":0,"mistakes":0}')
    const hinted = run(started(), [{ type: 'hint' }])
    expect(serialize(hinted.state, STORAGE_KEYS.METRICS, T0)).toBe(
      '{"timer":0,"mistakes":0,"hints":1}',
    )
    expect(hinted.effects).toContainEqual({ kind: 'save', key: STORAGE_KEYS.METRICS, when: 'now' })
  })
})

describe('the solved puzzle for the statistics', () => {
  const won = (): State =>
    run(started(NEAR), [
      { type: 'select', index: 0 as CellIndex },
      { type: 'digit', digit: 5 },
    ]).state

  it('reads the puzzle, its level, the time, the mistakes, the hints and the day', () => {
    expect(selectWinRecord(won())).toEqual({
      puzzle: NEAR.replaceAll('0', '.'),
      difficulty: 'easy',
      seconds: 0,
      mistakes: 0,
      hints: 0,
      daily: null,
    })
    expect(selectWin(won())).toEqual({ difficulty: 'easy', mistakes: 0, daily: null })
  })

  it('is nothing while playing, and nothing for a puzzle without a level', () => {
    expect(selectWinRecord(started())).toBeNull()
    const custom = won()
    const game = custom.game
    if (game.mode !== 'won') throw new Error(game.mode)
    expect(
      selectWinRecord({ ...custom, game: { ...game, play: { ...game.play, difficulty: null } } }),
    ).toBeNull()
  })

  it('carries the day of a daily puzzle', () => {
    const asked = update(INITIAL_STATE, { type: 'daily', day: DAY }, T0).state
    const out = run(generated(asked, NEAR).state, [
      { type: 'select', index: 0 as CellIndex },
      { type: 'digit', digit: 5 },
    ]).state
    expect(selectWinRecord(out)).toMatchObject({ difficulty: 'hard', daily: DAY })
  })
})
