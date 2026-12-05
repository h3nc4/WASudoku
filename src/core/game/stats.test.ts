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

import { DIFFICULTIES } from '../pool'
import {
  averageSeconds,
  currentStreak,
  EMPTY_LEVEL,
  EMPTY_STATS,
  levelsOf,
  longestStreak,
  recordWin,
  solvedOn,
  type Stats,
  totalSolved,
  type WinRecord,
  withDay,
} from './stats'

const win = (over: Partial<WinRecord> = {}): WinRecord => ({
  puzzle: '1'.repeat(81),
  difficulty: 'easy',
  seconds: 100,
  mistakes: 0,
  hints: 0,
  daily: null,
  ...over,
})

describe('recordWin', () => {
  it('starts empty, one entry per difficulty in order', () => {
    expect(Object.keys(EMPTY_STATS.levels)).toEqual([...DIFFICULTIES])
    expect(EMPTY_STATS.days).toEqual([])
    expect(totalSolved(EMPTY_STATS)).toBe(0)
  })

  it('adds a win to its own level and no other', () => {
    const next = recordWin(
      EMPTY_STATS,
      win({ difficulty: 'hard', seconds: 300, mistakes: 2, hints: 1 }),
    )
    expect(next.levels.hard).toEqual({
      solved: 1,
      bestSeconds: 300,
      totalSeconds: 300,
      mistakes: 2,
      hints: 1,
    })
    expect(next.levels.easy).toBe(EMPTY_LEVEL)
    expect(next.lastWin).toBe('1'.repeat(81))
    expect(totalSolved(next)).toBe(1)
  })

  it('keeps the best time and sums the rest', () => {
    const first = recordWin(EMPTY_STATS, win({ puzzle: 'a'.repeat(81), seconds: 120, mistakes: 1 }))
    const slower = recordWin(first, win({ puzzle: 'b'.repeat(81), seconds: 200, hints: 2 }))
    const faster = recordWin(slower, win({ puzzle: 'c'.repeat(81), seconds: 90 }))
    expect(slower.levels.easy.bestSeconds).toBe(120)
    expect(faster.levels.easy).toEqual({
      solved: 3,
      bestSeconds: 90,
      totalSeconds: 410,
      mistakes: 1,
      hints: 2,
    })
  })

  it('counts a puzzle once however often its solved board is stepped back and forth', () => {
    const once = recordWin(EMPTY_STATS, win())
    expect(recordWin(once, win())).toBe(once)
    const other = recordWin(once, win({ puzzle: '2'.repeat(81) }))
    expect(other.levels.easy.solved).toBe(2)
  })

  it('lists a daily day once and keeps the list sorted', () => {
    let stats: Stats = EMPTY_STATS
    for (const [i, day] of ['2026-12-03', '2026-12-01', '2026-12-03', '2026-12-02'].entries()) {
      stats = recordWin(stats, win({ puzzle: String(i).repeat(81), daily: day }))
    }
    expect(stats.days).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
    expect(stats.levels.easy.solved).toBe(4)
  })

  it('leaves the days alone for a puzzle that is no daily', () => {
    expect(recordWin(EMPTY_STATS, win()).days).toBe(EMPTY_STATS.days)
  })
})

describe('withDay', () => {
  it('returns the very list when the day is in it', () => {
    const days = ['2026-12-01']
    expect(withDay(days, '2026-12-01')).toBe(days)
    expect(withDay(days, '2026-11-30')).toEqual(['2026-11-30', '2026-12-01'])
  })
})

describe('averageSeconds', () => {
  it('is nothing before the first solve and rounds after', () => {
    expect(averageSeconds(EMPTY_LEVEL)).toBeNull()
    expect(averageSeconds({ ...EMPTY_LEVEL, solved: 3, totalSeconds: 100 })).toBe(33)
    expect(averageSeconds({ ...EMPTY_LEVEL, solved: 2, totalSeconds: 101 })).toBe(51)
  })
})

describe('levelsOf', () => {
  it('builds one entry for each level, in order', () => {
    expect(Object.entries(levelsOf((level) => level.length))).toEqual([
      ['easy', 4],
      ['medium', 6],
      ['hard', 4],
      ['expert', 6],
      ['extreme', 7],
    ])
  })
})

describe('streaks', () => {
  const days = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-30', '2026-12-01', '2026-12-02']

  it('finds the longest run of consecutive days, across a month end', () => {
    expect(longestStreak(days)).toBe(3)
    expect(longestStreak(['2026-11-30', '2026-12-01'])).toBe(2)
    expect(longestStreak(['2028-02-28', '2028-02-29', '2028-03-01'])).toBe(3)
    expect(longestStreak([])).toBe(0)
  })

  it('counts the run that ends today or yesterday as the current one', () => {
    expect(currentStreak(days, '2026-12-02')).toBe(3)
    expect(currentStreak(days, '2026-12-03')).toBe(3)
  })

  it('drops to zero once a whole day has passed without one', () => {
    expect(currentStreak(days, '2026-12-04')).toBe(0)
    expect(currentStreak([], '2026-12-04')).toBe(0)
  })

  it('ignores a day that is no date and a today that is none', () => {
    expect(currentStreak(['2026-12-02', 'soon'], '2026-12-02')).toBe(1)
    expect(currentStreak(days, 'today')).toBe(0)
  })

  it('stays alive through a clock set back, where today falls before the last day', () => {
    expect(currentStreak(days, '2026-11-01')).toBe(3)
  })

  it('knows which days are done', () => {
    expect(solvedOn(days, '2026-12-01')).toBe(true)
    expect(solvedOn(days, '2026-12-03')).toBe(false)
  })
})
