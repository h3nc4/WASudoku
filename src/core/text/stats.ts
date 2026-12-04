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
import type { DayKey } from '../daily'
import { averageSeconds, currentStreak, longestStreak, type Stats } from '../game/stats'
import { DIFFICULTIES, type Difficulty } from '../pool'
import { formatTime } from './format'
import { DIFFICULTY_NAMES } from './labels'

const PLURALS = new Intl.PluralRules('en')

const days = (count: number): string =>
  `${String(count)} ${PLURALS.select(count) === 'one' ? 'day' : 'days'}`

export const STATS_TEXT = {
  statsOpen: 'Statistics',
  statsTitle: 'Statistics',
  streakCurrent: 'Current streak',
  streakLongest: 'Longest streak',
  dailySolved: 'Dailies solved',
  colLevel: 'Level',
  colSolved: 'Solved',
  colBest: 'Best',
  colAverage: 'Average',
  colMistakes: 'Mistakes',
  colHints: 'Hints',
  export: 'Export',
  import: 'Import',
  importNote: 'Statistics stay in this browser. Import replaces what is kept here.',
  /** A time that does not exist yet. */
  noTime: '--:--',
  days,
  exported: 'Statistics exported.',
  imported: 'Statistics imported.',
  importFailed: 'That file is not WASudoku statistics.',
  loadFailed: 'Statistics could not load. Try again.',
  winBest: (level: string, time: string): string => `Best ${level} time: ${time}.`,
  winIsBest: 'Your best time yet.',
  winStreak: (count: number): string => `Daily streak: ${days(count)}.`,
} as const

const timeOrNone = (seconds: number | null): string =>
  seconds === null ? STATS_TEXT.noTime : formatTime(seconds)

/** One row of the statistics table as text. */
export interface StatsRow {
  readonly level: Difficulty
  readonly solved: string
  readonly best: string
  readonly average: string
  readonly mistakes: string
  readonly hints: string
}

/** What the statistics dialog shows, every figure already written out. */
export interface StatsView {
  readonly current: string
  readonly longest: string
  readonly daily: string
  readonly rows: readonly StatsRow[]
}

export function statsView(stats: Stats, today: DayKey): StatsView {
  return {
    current: days(currentStreak(stats.days, today)),
    longest: days(longestStreak(stats.days)),
    daily: String(stats.days.length),
    rows: DIFFICULTIES.map((level) => {
      const entry = stats.levels[level]
      return {
        level,
        solved: String(entry.solved),
        best: timeOrNone(entry.bestSeconds),
        average: timeOrNone(averageSeconds(entry)),
        mistakes: String(entry.mistakes),
        hints: String(entry.hints),
      }
    }),
  }
}

/** The win dialog's lines on the best time of the level and the daily streak. */
export function winStatsText(
  win: { readonly difficulty: Difficulty | null; readonly daily: DayKey | null },
  stats: Stats,
  seconds: number,
): string {
  const parts: string[] = []
  if (win.difficulty !== null) {
    const level = stats.levels[win.difficulty]
    if (level.bestSeconds !== null) {
      parts.push(
        STATS_TEXT.winBest(DIFFICULTY_NAMES[win.difficulty], formatTime(level.bestSeconds)),
      )
    }
    if (level.solved > 1 && level.bestSeconds === seconds) parts.push(STATS_TEXT.winIsBest)
  }
  if (win.daily !== null) parts.push(STATS_TEXT.winStreak(currentStreak(stats.days, win.daily)))
  return parts.join(' ')
}
