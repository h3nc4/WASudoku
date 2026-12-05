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

import { dayNumber } from '../daily'
import { DIFFICULTIES, type Difficulty } from '../pool'

/** What one difficulty has added up to. Averages are derived, so the sums are what is kept. */
export interface LevelStats {
  readonly solved: number
  readonly bestSeconds: number | null
  readonly totalSeconds: number
  readonly mistakes: number
  readonly hints: number
}

export interface Stats {
  readonly levels: Readonly<Record<Difficulty, LevelStats>>
  /** The days whose daily puzzle was solved, oldest first. */
  readonly days: readonly string[]
  /** The puzzle of the last recorded win, so stepping a solved board back and forth counts once. */
  readonly lastWin: string | null
}

/** A solved puzzle as the statistics count it. Custom puzzles have no difficulty and are never recorded. */
export interface WinRecord {
  readonly puzzle: string
  readonly difficulty: Difficulty
  readonly seconds: number
  readonly mistakes: number
  readonly hints: number
  readonly daily: string | null
}

export const EMPTY_LEVEL: LevelStats = {
  solved: 0,
  bestSeconds: null,
  totalSeconds: 0,
  mistakes: 0,
  hints: 0,
}

/** One entry per difficulty, built by `make`. */
export const levelsOf = <T>(make: (level: Difficulty) => T): Readonly<Record<Difficulty, T>> => ({
  easy: make('easy'),
  medium: make('medium'),
  hard: make('hard'),
  expert: make('expert'),
  extreme: make('extreme'),
})

export const EMPTY_STATS: Stats = { levels: levelsOf(() => EMPTY_LEVEL), days: [], lastWin: null }

/** Adds a win. The same puzzle twice in a row is one win, and a day is listed once. */
export function recordWin(stats: Stats, win: WinRecord): Stats {
  if (stats.lastWin === win.puzzle) return stats
  const level = stats.levels[win.difficulty]
  const next: LevelStats = {
    solved: level.solved + 1,
    bestSeconds:
      level.bestSeconds === null ? win.seconds : Math.min(level.bestSeconds, win.seconds),
    totalSeconds: level.totalSeconds + win.seconds,
    mistakes: level.mistakes + win.mistakes,
    hints: level.hints + win.hints,
  }
  const days = win.daily === null ? stats.days : withDay(stats.days, win.daily)
  return { levels: { ...stats.levels, [win.difficulty]: next }, days, lastWin: win.puzzle }
}

/** The days with one more, kept sorted. A day already there leaves the list as it was. */
export function withDay(days: readonly string[], day: string): readonly string[] {
  return days.includes(day) ? days : [...days, day].sort((a, b) => a.localeCompare(b))
}

/** Whole seconds a solve took on average, or null before the first. */
export const averageSeconds = ({ solved, totalSeconds }: LevelStats): number | null =>
  solved === 0 ? null : Math.round(totalSeconds / solved)

export const totalSolved = (stats: Stats): number =>
  DIFFICULTIES.reduce((sum, level) => sum + stats.levels[level].solved, 0)

interface Runs {
  /** How long each run of consecutive days lasts, oldest run first. */
  readonly lengths: readonly number[]
  /** The day number the last run ends on. */
  readonly end: number | null
}

function runsOf(days: readonly string[]): Runs {
  const lengths: number[] = []
  let run = 0
  let end: number | null = null
  for (const day of days) {
    const number = dayNumber(day)
    if (number === null) continue
    if (end !== null && number !== end + 1) {
      lengths.push(run)
      run = 0
    }
    run += 1
    end = number
  }
  if (run > 0) lengths.push(run)
  return { lengths, end }
}

/** The longest run of consecutive days ever solved. */
export const longestStreak = (days: readonly string[]): number =>
  Math.max(0, ...runsOf(days).lengths)

/** The run that ends today or yesterday, since today's puzzle may still be solved. */
export function currentStreak(days: readonly string[], today: string): number {
  const now = dayNumber(today)
  const { lengths, end } = runsOf(days)
  const last = lengths.at(-1)
  return now === null || end === null || last === undefined || now - end > 1 ? 0 : last
}

export const solvedOn = (days: readonly string[], day: string): boolean => days.includes(day)
