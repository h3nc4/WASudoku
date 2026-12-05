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

import { isBoardString } from '../board'
import { dayNumber } from '../daily'
import { EMPTY_LEVEL, levelsOf, type LevelStats, type Stats } from '../game/stats'
import type { Loaded } from './storage'

/** The key the statistics live under, apart from the game's keys, which a new game never rewrites. */
export const STATS_KEY = 'wasudoku.stats'

/** Tells an export from any other JSON file, which an import refuses. */
export const STATS_FORMAT = 'wasudoku-stats'

export const STATS_VERSION = 1

/** One step that lifts a stored record from the version it is keyed under to the next. */
export type Migration = (raw: Record<string, unknown>) => Record<string, unknown>

/** Steps by the version they read. A new format adds its step here, and no stored text is ever rejected for being old. */
export const STATS_MIGRATIONS: Readonly<Record<number, Migration>> = {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const fail = (reason: string): never => {
  throw new Error(reason)
}

const isCount = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

/** Applies each step from the record's version up to `target`, and refuses a record from a newer version. */
export function migrate(
  raw: Record<string, unknown>,
  steps: Readonly<Record<number, Migration>>,
  target: number,
): Record<string, unknown> {
  const { version } = raw
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return fail('Bad stats version')
  }
  let record = raw
  for (let at = version; at < target; at += 1) {
    const step = steps[at]
    if (step === undefined) return fail(`No migration from stats version ${String(at)}`)
    record = step(record)
  }
  return version > target ? fail('Stats are from a newer version') : { ...record, version: target }
}

function readLevel(raw: unknown): LevelStats {
  if (raw === undefined) return EMPTY_LEVEL
  if (!isRecord(raw)) return fail('Bad stats level')
  const { solved, bestSeconds, totalSeconds, mistakes, hints } = raw
  const best = bestSeconds === null || isCount(bestSeconds) ? bestSeconds : fail('Bad best time')
  if (!isCount(solved) || !isCount(totalSeconds) || !isCount(mistakes) || !isCount(hints)) {
    return fail('Bad stats count')
  }
  return { solved, bestSeconds: best, totalSeconds, mistakes, hints }
}

function readDays(raw: unknown): readonly string[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) return fail('Bad stats days')
  const days: unknown[] = raw
  const valid = days.filter((day): day is string => dayNumber(day) !== null)
  if (valid.length !== days.length) fail('Bad stats day')
  return [...new Set(valid)].sort((a, b) => a.localeCompare(b))
}

function readLastWin(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null
  return typeof raw === 'string' && isBoardString(raw) ? raw : fail('Bad last win')
}

function readStatsValue(raw: unknown): Stats {
  if (!isRecord(raw) || raw['format'] !== STATS_FORMAT) return fail('Not a statistics file')
  const record = migrate(raw, STATS_MIGRATIONS, STATS_VERSION)
  const levels = record['levels']
  if (levels !== undefined && !isRecord(levels)) return fail('Bad stats levels')
  return {
    levels: levelsOf((level) => readLevel(levels?.[level])),
    days: readDays(record['days']),
    lastWin: readLastWin(record['lastWin']),
  }
}

/** The statistics as text, in one form for storage and for an export file. */
export const writeStats = (stats: Stats, indent?: number): string =>
  JSON.stringify(
    {
      format: STATS_FORMAT,
      version: STATS_VERSION,
      levels: stats.levels,
      days: stats.days,
      lastWin: stats.lastWin,
    },
    null,
    indent,
  )

/** Reads stored or imported text. Empty text, like a missing key, is absent, and anything unreadable is corrupt. */
export function readStats(text: string | null): Loaded<Stats> {
  if (text === null || text === '') return { status: 'absent' }
  try {
    return { status: 'ok', value: readStatsValue(JSON.parse(text)) }
  } catch (error) {
    return { status: 'corrupt', reason: String(error) }
  }
}
