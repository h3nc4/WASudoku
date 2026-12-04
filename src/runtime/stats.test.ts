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
import { describe, expect, it, vi } from 'vitest'

import { STATS_KEY, writeStats } from '../core/codec/stats'
import { EMPTY_STATS, recordWin, type WinRecord } from '../core/game/stats'
import { MemoryStorage } from '../test/runtime-fakes'
import { createStatsStore, localToday, STATS_BACKUP_KEY } from './stats'

const win = (over: Partial<WinRecord> = {}): WinRecord => ({
  puzzle: '1'.repeat(81),
  difficulty: 'easy',
  seconds: 100,
  mistakes: 0,
  hints: 0,
  daily: null,
  ...over,
})

const log = () => ({ error: vi.fn() })

describe('localToday', () => {
  it('is the local calendar day', () => {
    expect(localToday(new Date(2026, 11, 3, 23, 30))).toBe('2026-12-03')
    expect(localToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('createStatsStore', () => {
  it('starts empty and writes nothing until something counts', () => {
    const storage = new MemoryStorage()
    const store = createStatsStore(storage, log())
    expect(store.stats()).toBe(EMPTY_STATS)
    expect(storage.writes).toEqual([])
  })

  it('counts a win and saves the statistics at once', () => {
    const storage = new MemoryStorage()
    const store = createStatsStore(storage, log())
    store.record(win())
    expect(store.stats().levels.easy.solved).toBe(1)
    expect(storage.writes).toEqual([[STATS_KEY, writeStats(store.stats())]])
  })

  it('counts the puzzle just counted once, and saves once', () => {
    const storage = new MemoryStorage()
    const store = createStatsStore(storage, log())
    store.record(win())
    store.record(win())
    expect(store.stats().levels.easy.solved).toBe(1)
    expect(storage.writes).toHaveLength(1)
  })

  it('loads what an earlier visit saved', () => {
    const saved = recordWin(EMPTY_STATS, win({ daily: '2026-12-03' }))
    const store = createStatsStore(new MemoryStorage({ [STATS_KEY]: writeStats(saved) }), log())
    expect(store.stats()).toEqual(saved)
  })

  it('keeps unreadable text aside, logs it, and starts empty', () => {
    const storage = new MemoryStorage({ [STATS_KEY]: '{"broken' })
    const logger = log()
    const store = createStatsStore(storage, logger)
    expect(store.stats()).toBe(EMPTY_STATS)
    expect(storage.items.get(STATS_BACKUP_KEY)).toBe('{"broken')
    expect(logger.error).toHaveBeenCalledTimes(1)
    expect(storage.items.get(STATS_KEY)).toBe('{"broken')
  })

  it('reads nothing, and logs, when storage refuses access', () => {
    const storage = new MemoryStorage()
    storage.getItem = () => {
      throw new DOMException('denied', 'SecurityError')
    }
    const logger = log()
    expect(createStatsStore(storage, logger).stats()).toBe(EMPTY_STATS)
    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  it('logs a full storage rather than failing the win that saved', () => {
    const storage = new MemoryStorage()
    storage.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
    const logger = log()
    const store = createStatsStore(storage, logger)
    store.record(win())
    expect(store.stats().levels.easy.solved).toBe(1)
    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  it('replaces everything with an imported set and saves it', () => {
    const storage = new MemoryStorage()
    const store = createStatsStore(storage, log())
    store.record(win())
    const other = recordWin(EMPTY_STATS, win({ difficulty: 'hard', puzzle: '2'.repeat(81) }))
    store.replace(other)
    expect(store.stats()).toBe(other)
    expect(storage.items.get(STATS_KEY)).toBe(writeStats(other))
  })

  it('exports the text that imports back, indented for a person to read', () => {
    const store = createStatsStore(new MemoryStorage(), log())
    store.record(win({ daily: '2026-12-03' }))
    const text = store.exportText()
    expect(text).toBe(writeStats(store.stats(), 2))
    const copy = createStatsStore(new MemoryStorage(), log())
    expect(copy.importText(text)).toBe(true)
    expect(copy.stats()).toEqual(store.stats())
  })

  it('refuses text that is no export and leaves the statistics alone', () => {
    const store = createStatsStore(new MemoryStorage(), log())
    store.record(win())
    const before = store.stats()
    expect(store.importText('{"hello":1}')).toBe(false)
    expect(store.importText('')).toBe(false)
    expect(store.importText('{')).toBe(false)
    expect(store.stats()).toBe(before)
  })
})
