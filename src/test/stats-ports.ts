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
import { STATS_KEY, writeStats } from '../core/codec/stats'
import { EMPTY_STATS, recordWin, type Stats, type WinRecord } from '../core/game/stats'
import { createStatsStore } from '../runtime/stats'
import type { StatsPorts } from '../ui/stats'
import { MemoryStorage } from './runtime-fakes'

export const TODAY = '2026-12-03'

/** The statistics ports of a page over a memory store, a fixed day and a download that only records. */
export function fakeStatsPorts(
  storage: MemoryStorage = new MemoryStorage(),
  over: Partial<StatsPorts> = {},
): StatsPorts & { readonly downloads: [name: string, text: string][] } {
  const downloads: [string, string][] = []
  return {
    store: createStatsStore(storage, { error: () => undefined }),
    today: () => TODAY,
    download: (name, text) => {
      downloads.push([name, text])
    },
    ...over,
    downloads,
  }
}

export { EMPTY_STATS, recordWin }

/** A solved puzzle for the statistics, easy and unhinted unless the test says otherwise. */
export const winOf = (over: Partial<WinRecord> = {}): WinRecord => ({
  puzzle: '1'.repeat(81),
  difficulty: 'easy',
  seconds: 90,
  mistakes: 0,
  hints: 0,
  daily: null,
  ...over,
})

/** A memory store already filled with these statistics, as an earlier visit left it. */
export const storageWith = (stats: Stats): MemoryStorage =>
  new MemoryStorage({ [STATS_KEY]: writeStats(stats) })
