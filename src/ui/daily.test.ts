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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { harness, mountPage, pendingId } from '../test/app-page'
import { MemoryStorage } from '../test/runtime-fakes'
import {
  EMPTY_STATS,
  fakeStatsPorts,
  recordWin,
  storageWith,
  TODAY,
  winOf,
} from '../test/stats-ports'
import { bindDaily } from './daily'

const entries = () => [...document.querySelectorAll<HTMLButtonElement>('[data-action="daily"]')]
const label = (entry: HTMLElement) => entry.querySelector('[data-daily-label]')?.textContent
const done = (entry: HTMLElement) => !entry.querySelector<HTMLElement>('[data-daily-done]')?.hidden

describe('bindDaily', () => {
  let dispose: () => void = () => undefined

  beforeEach(() => {
    mountPage()
  })

  afterEach(() => {
    dispose()
    vi.unstubAllGlobals()
  })

  function start(storage = new MemoryStorage(), over: Parameters<typeof fakeStatsPorts>[1] = {}) {
    const test = harness()
    const ports = fakeStatsPorts(storage, over)
    dispose = bindDaily(document, test.store, ports)
    return { test, ports }
  }

  it('finds an entry in the new puzzle menu and one on the selection screen', () => {
    start()
    expect(entries()).toHaveLength(2)
    expect(entries().map((entry) => entry.closest('#new-menu, #selection-screen')?.id)).toEqual([
      'new-menu',
      'selection-screen',
    ])
  })

  it('names the level the weekday sets, and shows no mark before the day is done', () => {
    start()
    for (const entry of entries()) {
      expect(label(entry)).toBe('Daily puzzle, Hard')
      expect(done(entry)).toBe(false)
      expect(entry.disabled).toBe(false)
      expect(entry).not.toHaveAttribute('aria-busy')
    }
  })

  it('marks the day done once its puzzle is solved', () => {
    start(storageWith(recordWin(EMPTY_STATS, winOf({ difficulty: 'hard', daily: TODAY }))))
    expect(entries().map(done)).toEqual([true, true])
  })

  it('does not mark a day that is another one', () => {
    start(storageWith(recordWin(EMPTY_STATS, winOf({ daily: '2026-12-02' }))))
    expect(entries().map(done)).toEqual([false, false])
  })

  it('is busy while its puzzle generates, and the levels are not', () => {
    const { test } = start()
    test.store.dispatch({ type: 'daily', day: TODAY })
    expect(pendingId(test)).toBeGreaterThan(0)
    for (const entry of entries()) {
      expect(entry).toHaveAttribute('aria-busy', 'true')
      expect(entry.disabled).toBe(true)
    }
    expect(
      document.querySelector('#selection-screen [data-difficulty="hard"]'),
    ).not.toHaveAttribute('aria-busy', 'true')
  })

  it('reads the day again as the menu opens, so midnight changes the label', () => {
    let day = '2026-12-03'
    start(new MemoryStorage(), { today: () => day })
    day = '2026-12-06'
    document.getElementById('new-menu')?.dispatchEvent(new Event('toggle'))
    expect(label(entries()[0] as HTMLElement)).toBe('Daily puzzle, Extreme')
  })
})
