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

import { EMPTY_STATS, recordWin } from '../game/stats'
import { dailyView } from './daily'

describe('dailyView', () => {
  it('says the level of the day and whether the day is done', () => {
    const solved = recordWin(EMPTY_STATS, {
      puzzle: 'a',
      difficulty: 'hard',
      seconds: 100,
      mistakes: 0,
      hints: 0,
      daily: '2026-12-03',
    })
    expect(dailyView(solved, '2026-12-03')).toEqual({ label: 'Daily puzzle, Hard', done: true })
    expect(dailyView(EMPTY_STATS, '2026-12-05')).toEqual({
      label: 'Daily puzzle, Expert',
      done: false,
    })
  })

  it('falls back to the plain name for a day that is none', () => {
    expect(dailyView(EMPTY_STATS, 'soon')).toEqual({ label: 'Daily puzzle', done: false })
  })
})
