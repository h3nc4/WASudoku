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

import { mountPage, playing } from '../test/app-page'
import { MemoryStorage } from '../test/runtime-fakes'
import {
  EMPTY_STATS,
  fakeStatsPorts,
  recordWin,
  storageWith,
  TODAY,
  winOf,
} from '../test/stats-ports'
import { bindStatsDialog, downloadText, EXPORT_FILE } from './stats'

const byId = (id: string) => document.getElementById(id) as HTMLElement
const dialog = () => byId('stats-dialog') as HTMLDialogElement
const text = (selector: string) => document.querySelector(selector)?.textContent
const toaster = () =>
  ({ show: vi.fn(), raise: vi.fn() }) as never as Parameters<typeof bindStatsDialog>[3]

describe('bindStatsDialog', () => {
  let dispose: () => void = () => undefined
  let opener: () => void = () => undefined

  beforeEach(() => {
    mountPage()
  })

  afterEach(() => {
    dispose()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  function start(
    test = playing(),
    storage = new MemoryStorage(),
    over: Parameters<typeof fakeStatsPorts>[1] = {},
  ) {
    const ports = fakeStatsPorts(storage, over)
    const toasts = toaster()
    const bound = bindStatsDialog(document, test.store, ports, toasts)
    dispose = bound.dispose
    opener = bound.open
    return { test, ports, toasts, storage }
  }

  it('opens the dialog from its header button, drawing the statistics first', () => {
    const stats = recordWin(
      EMPTY_STATS,
      winOf({ difficulty: 'hard', seconds: 125, mistakes: 2, hints: 1, daily: TODAY }),
    )
    const { toasts } = start(playing(), storageWith(stats))
    expect(dialog().open).toBe(false)
    opener()
    expect(dialog().open).toBe(true)
    expect(toasts.raise).toHaveBeenCalled()
    expect(text('[data-stat="current"]')).toBe('1 day')
    expect(text('[data-stat="longest"]')).toBe('1 day')
    expect(text('[data-stat="daily"]')).toBe('1')
    const row = (cell: string) => text(`[data-level="hard"] [data-cell="${cell}"]`)
    expect([row('solved'), row('best'), row('average'), row('mistakes'), row('hints')]).toEqual([
      '1',
      '02:05',
      '02:05',
      '2',
      '1',
    ])
    expect(text('[data-level="easy"] [data-cell="best"]')).toBe('--:--')
  })

  it('keeps the win line hidden outside a win', () => {
    start()
    expect(byId('win-stats').hidden).toBe(true)
    expect(byId('win-stats')).toHaveTextContent('')
  })

  it('exports the statistics as a file and says so', () => {
    const { ports, toasts } = start()
    document.querySelector<HTMLElement>('[data-action="export-stats"]')?.click()
    expect(ports.downloads).toEqual([[EXPORT_FILE, ports.store.exportText()]])
    expect(toasts.show).toHaveBeenCalledWith('Statistics exported.', {
      id: 'stats',
      tone: 'success',
    })
  })

  describe('importing', () => {
    const file = () => byId('stats-file') as HTMLInputElement
    const choose = (content: string | null) => {
      Object.defineProperty(file(), 'files', {
        configurable: true,
        value: content === null ? [] : [{ text: () => Promise.resolve(content) }],
      })
      file().dispatchEvent(new Event('change'))
    }
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

    it('opens the file chooser from its button', () => {
      start()
      const click = vi.spyOn(file(), 'click').mockImplementation(() => undefined)
      document.querySelector<HTMLElement>('[data-action="import-stats"]')?.click()
      expect(click).toHaveBeenCalledOnce()
    })

    it('replaces the statistics with a valid file', async () => {
      const { ports, toasts } = start()
      const set = recordWin(
        EMPTY_STATS,
        winOf({ difficulty: 'expert', seconds: 777, mistakes: 1, daily: '2026-12-01' }),
      )
      const exporter = fakeStatsPorts()
      exporter.store.replace(set)
      choose(exporter.store.exportText())
      await settle()
      expect(ports.store.stats()).toEqual(set)
      expect(text('[data-level="expert"] [data-cell="best"]')).toBe('12:57')
      expect(toasts.show).toHaveBeenCalledWith('Statistics imported.', {
        id: 'stats',
        tone: 'success',
      })
    })

    it('refuses a file that is not an export, leaving the statistics', async () => {
      const { ports, toasts } = start()
      const before = ports.store.stats()
      choose('{"nope":true}')
      await settle()
      expect(ports.store.stats()).toBe(before)
      expect(toasts.show).toHaveBeenCalledWith('That file is not WASudoku statistics.', {
        id: 'stats',
        tone: 'error',
      })
    })

    it('refuses a file that cannot be read', async () => {
      const { toasts } = start()
      Object.defineProperty(file(), 'files', {
        configurable: true,
        value: [{ text: () => Promise.reject(new Error('gone')) }],
      })
      file().dispatchEvent(new Event('change'))
      await settle()
      expect(toasts.show).toHaveBeenCalledWith('That file is not WASudoku statistics.', {
        id: 'stats',
        tone: 'error',
      })
    })

    it('does nothing when the chooser closes with no file', async () => {
      const { toasts } = start()
      choose(null)
      await settle()
      expect(toasts.show).not.toHaveBeenCalled()
    })
  })

  it('saves the export through a link when the page gives no download of its own', () => {
    const { store, today } = fakeStatsPorts()
    const page = playing().store
    const create = vi.fn(() => 'blob:page')
    vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    dispose = bindStatsDialog(document, page, { store, today }, toaster()).dispose
    document.querySelector<HTMLElement>('[data-action="export-stats"]')?.click()
    expect(create).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    click.mockRestore()
  })
})

describe('downloadText', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('saves the text through a link that is gone again, and frees the address after', () => {
    vi.useFakeTimers()
    const create = vi.fn(() => 'blob:fake')
    const revoke = vi.fn()
    vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: revoke })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('stats.json')
      expect(this.href).toBe('blob:fake')
      expect(document.body.contains(this)).toBe(true)
    })
    downloadText(document, 'stats.json', '{}')
    expect(click).toHaveBeenCalledOnce()
    expect(document.querySelector('a[download]')).toBeNull()
    expect(create).toHaveBeenCalledOnce()
    expect(revoke).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(revoke).toHaveBeenCalledWith('blob:fake')
    click.mockRestore()
  })
})
