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
import { dailySpec, type DayKey } from '../daily'
import { solvedOn, type Stats } from '../game/stats'
import { DIFFICULTY_NAMES } from './labels'

export const DAILY_TEXT = {
  daily: 'Daily puzzle',
  dailyDone: 'Done',
  dailyOf: (level: string): string => `Daily puzzle, ${level}`,
} as const

/** What a daily entry of the menu says, from the day it stands for. */
export interface DailyView {
  readonly label: string
  readonly done: boolean
}

export function dailyView(stats: Stats, today: DayKey): DailyView {
  const spec = dailySpec(today)
  return {
    label: spec === null ? DAILY_TEXT.daily : DAILY_TEXT.dailyOf(DIFFICULTY_NAMES[spec.difficulty]),
    done: solvedOn(stats.days, today),
  }
}
