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

import {
  harness,
  mountPage,
  playing,
  savedGame,
  solvedExcept,
  STORAGE_KEYS,
} from '../test/app-page'
import { MemoryStorage } from '../test/runtime-fakes'
import { EMPTY_STATS, fakeStatsPorts, recordWin, winOf } from '../test/stats-ports'
import * as dialogModule from './stats'
import { bindStats } from './stats-entry'

const byId = (id: string) => document.getElementById(id) as HTMLElement
const SOLVED_PUZZLE = solvedExcept(2)

describe('bindStats', () => {
  let dispose: () => void = () => undefined

  beforeEach(() => {
    mountPage()
  })

  afterEach(() => {
    dispose()
  })

  function start(
    test = playing(),
    storage = new MemoryStorage(),
    load: Parameters<typeof bindStats>[4] = () => Promise.resolve(dialogModule),
  ) {
    const ports = fakeStatsPorts(storage)
    const toasts = { show: vi.fn(), raise: vi.fn() }
    dispose = bindStats(document, test.store, ports, toasts, load)
    return { test, ports, toasts }
  }

  const win = (test: ReturnType<typeof playing>) => {
    test.store.dispatch({ type: 'select', index: 2 as never })
    test.store.dispatch({ type: 'digit', digit: 4 })
  }

  it('counts a win once, and the line on the win dialog follows once the dialog has loaded', async () => {
    const { test, ports } = start(playing(SOLVED_PUZZLE))
    expect(ports.store.stats().levels.easy.solved).toBe(0)
    win(test)
    expect(ports.store.stats().levels.easy.solved).toBe(1)
    await vi.waitFor(() => {
      expect(byId('win-stats')).toHaveTextContent('Best Easy time: 00:00.')
    })
    expect(byId('win-stats').hidden).toBe(false)
    expect(byId('stats-dialog')).toHaveTextContent('1')
    test.store.dispatch({ type: 'undo' })
    test.store.dispatch({ type: 'redo' })
    expect(ports.store.stats().levels.easy.solved).toBe(1)
  })

  it('says so when a later win is the best yet', async () => {
    const { test, ports } = start(playing(SOLVED_PUZZLE))
    ports.store.replace(recordWin(EMPTY_STATS, winOf({ puzzle: '9'.repeat(81), seconds: 50 })))
    win(test)
    await vi.waitFor(() => {
      expect(byId('win-stats')).toHaveTextContent('Best Easy time: 00:00. Your best time yet.')
    })
  })

  it('counts a game loaded already won once, and not again after a reload', () => {
    const storage = new MemoryStorage()
    const loaded = () => playing(solvedExcept())
    const first = start(loaded(), storage)
    expect(first.test.state().game.mode).toBe('won')
    expect(first.ports.store.stats().levels.easy.solved).toBe(1)
    dispose()
    const second = start(loaded(), storage)
    expect(second.ports.store.stats().levels.easy.solved).toBe(1)
  })

  it('counts the day of a daily puzzle and names the streak it makes', async () => {
    const saved = JSON.parse(savedGame({ board: SOLVED_PUZZLE })) as Record<string, unknown>
    saved['daily'] = '2026-12-03'
    const test = harness({ [STORAGE_KEYS.GAME]: JSON.stringify(saved) })
    const { ports } = start(test)
    ports.store.replace(
      recordWin(EMPTY_STATS, winOf({ puzzle: '8'.repeat(81), seconds: 300, daily: '2026-12-02' })),
    )
    win(test)
    expect(ports.store.stats().days).toEqual(['2026-12-02', '2026-12-03'])
    await vi.waitFor(() => {
      expect(byId('win-stats')).toHaveTextContent('Daily streak: 2 days.')
    })
  })

  it('loads nothing until the header button is pressed, then once for every press', async () => {
    const load = vi.fn(() => Promise.resolve(dialogModule))
    const { toasts } = start(playing(), new MemoryStorage(), load)
    expect(load).not.toHaveBeenCalled()
    byId('stats-button').click()
    byId('stats-button').click()
    await vi.waitFor(() => {
      expect((byId('stats-dialog') as HTMLDialogElement).open).toBe(true)
    })
    expect(load).toHaveBeenCalledOnce()
    expect(toasts.raise).toHaveBeenCalled()
  })

  it('says so when the dialog cannot load, and tries again on the next press', async () => {
    const load = vi
      .fn<NonNullable<Parameters<typeof bindStats>[4]>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(dialogModule)
    const { toasts } = start(playing(), new MemoryStorage(), load)
    byId('stats-button').click()
    await vi.waitFor(() => {
      expect(toasts.show).toHaveBeenCalledWith('Statistics could not load. Try again.', {
        id: 'stats',
        tone: 'error',
      })
    })
    expect((byId('stats-dialog') as HTMLDialogElement).open).toBe(false)
    byId('stats-button').click()
    await vi.waitFor(() => {
      expect((byId('stats-dialog') as HTMLDialogElement).open).toBe(true)
    })
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('binds nothing when the page unbinds before the dialog arrives', async () => {
    const spy = vi.fn(dialogModule.bindStatsDialog)
    const loaded = { bindStatsDialog: spy }
    let release: () => void = () => undefined
    const load = () =>
      new Promise<typeof loaded>((resolve) => {
        release = () => {
          resolve(loaded)
        }
      })
    start(playing(), new MemoryStorage(), load)
    byId('stats-button').click()
    dispose()
    release()
    await Promise.resolve()
    await Promise.resolve()
    expect(spy).not.toHaveBeenCalled()
  })

  it('unbinds the dialog it loaded', async () => {
    start()
    byId('stats-button').click()
    await vi.waitFor(() => {
      expect((byId('stats-dialog') as HTMLDialogElement).open).toBe(true)
    })
    const click = vi.spyOn(byId('stats-file'), 'click').mockImplementation(() => undefined)
    dispose()
    await Promise.resolve()
    document.querySelector<HTMLElement>('[data-action="import-stats"]')?.click()
    expect(click).not.toHaveBeenCalled()
  })
})
