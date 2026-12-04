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

import { EMPTY_STATS, recordWin, type Stats } from '../game/stats'
import { DIFFICULTIES } from '../pool'
import { STATS_TEXT, statsView, winStatsText } from './stats'

const played = (): Stats => {
  let stats = EMPTY_STATS
  const wins = [
    { puzzle: 'a', difficulty: 'easy', seconds: 100, mistakes: 1, hints: 0, daily: '2026-12-02' },
    { puzzle: 'b', difficulty: 'easy', seconds: 61, mistakes: 0, hints: 2, daily: '2026-12-03' },
    { puzzle: 'c', difficulty: 'hard', seconds: 3601, mistakes: 3, hints: 1, daily: null },
  ] as const
  for (const win of wins) stats = recordWin(stats, win)
  return stats
}

describe('STATS_TEXT', () => {
  it('counts days with the English plural', () => {
    expect([STATS_TEXT.days(0), STATS_TEXT.days(1), STATS_TEXT.days(2)]).toEqual([
      '0 days',
      '1 day',
      '2 days',
    ])
  })
})

describe('statsView', () => {
  it('writes every figure, a missing time as dashes', () => {
    const view = statsView(played(), '2026-12-03')
    expect(view).toMatchObject({ current: '2 days', longest: '2 days', daily: '2' })
    expect(view.rows.map((row) => row.level)).toEqual([...DIFFICULTIES])
    expect(view.rows[0]).toEqual({
      level: 'easy',
      solved: '2',
      best: '01:01',
      average: '01:21',
      mistakes: '1',
      hints: '2',
    })
    expect(view.rows[1]).toMatchObject({ solved: '0', best: '--:--', average: '--:--' })
    expect(view.rows[2]).toMatchObject({ best: '60:01' })
  })

  it('shows a broken streak as none while the longest stays', () => {
    const view = statsView(played(), '2026-12-10')
    expect(view).toMatchObject({ current: '0 days', longest: '2 days' })
  })
})

describe('winStatsText', () => {
  const win = { difficulty: 'easy', daily: null } as const

  it('is empty for a custom puzzle, which keeps no statistics', () => {
    expect(winStatsText({ difficulty: null, daily: null }, played(), 10)).toBe('')
  })

  it('names the best time of the level', () => {
    expect(winStatsText(win, played(), 100)).toBe('Best Easy time: 01:01.')
  })

  it('says so when the win is the best yet, after the first solve', () => {
    expect(winStatsText(win, played(), 61)).toBe('Best Easy time: 01:01. Your best time yet.')
    const first = recordWin(EMPTY_STATS, {
      puzzle: 'z',
      difficulty: 'medium',
      seconds: 5,
      mistakes: 0,
      hints: 0,
      daily: null,
    })
    expect(winStatsText({ difficulty: 'medium', daily: null }, first, 5)).toBe(
      'Best Medium time: 00:05.',
    )
  })

  it('adds the daily streak for a daily win, and no best before a record exists', () => {
    expect(winStatsText({ difficulty: 'easy', daily: '2026-12-03' }, played(), 100)).toBe(
      'Best Easy time: 01:01. Daily streak: 2 days.',
    )
    expect(winStatsText({ difficulty: 'hard', daily: '2026-12-03' }, EMPTY_STATS, 100)).toBe(
      'Daily streak: 0 days.',
    )
  })
})
