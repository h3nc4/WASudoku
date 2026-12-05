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
import { signal } from 'alien-signals'

import { readStats, STATS_KEY, writeStats } from '../core/codec/stats'
import { dayKeyOf } from '../core/daily'
import { EMPTY_STATS, recordWin, type Stats, type WinRecord } from '../core/game/stats'
import type { KeyValueStore, Logger } from './deps'
import type { Read } from './signals'

const EXPORT_INDENT = 2

/** Where text that failed to decode is kept, so the next save does not destroy what a person might repair. */
export const STATS_BACKUP_KEY = `${STATS_KEY}.unreadable`

export type { Stats }

/** The player's local calendar day, "2026-12-03", which a new day changes at local midnight. */
export const localToday = (date: Date = new Date()): string => dayKeyOf(date)

export interface StatsStore {
  readonly stats: Read<Stats>
  /** Counts a solved puzzle and saves. The puzzle counted just before is not counted again. */
  readonly record: (win: WinRecord) => void
  /** Swaps every statistic for an imported set and saves. */
  readonly replace: (stats: Stats) => void
  /** The statistics as an export file's text. */
  readonly exportText: () => string
  /** Replaces the statistics with an export file's text, and says whether it was one. */
  readonly importText: (text: string) => boolean
}

function read(storage: KeyValueStore, log: Logger): string | null {
  try {
    return storage.getItem(STATS_KEY)
  } catch (error) {
    log.error(`Could not read ${STATS_KEY}:`, error)
    return null
  }
}

function write(storage: KeyValueStore, key: string, text: string, log: Logger): void {
  try {
    storage.setItem(key, text)
  } catch (error) {
    log.error(`Could not save ${key}:`, error)
  }
}

/** Statistics kept in storage apart from the game, loaded once and written on every change. */
export function createStatsStore(storage: KeyValueStore, log: Logger): StatsStore {
  const text = read(storage, log)
  const loaded = readStats(text)
  if (loaded.status === 'corrupt' && text !== null) {
    log.error(`Kept the unreadable ${STATS_KEY}:`, loaded.reason)
    write(storage, STATS_BACKUP_KEY, text, log)
  }
  const current = signal(loaded.status === 'ok' ? loaded.value : EMPTY_STATS)

  const set = (next: Stats): void => {
    if (next === current()) return
    current(next)
    write(storage, STATS_KEY, writeStats(next), log)
  }
  return {
    stats: () => current(),
    record: (win) => {
      set(recordWin(current(), win))
    },
    replace: set,
    exportText: () => writeStats(current(), EXPORT_INDENT),
    importText: (imported) => {
      const parsed = readStats(imported)
      if (parsed.status === 'ok') set(parsed.value)
      return parsed.status === 'ok'
    },
  }
}
