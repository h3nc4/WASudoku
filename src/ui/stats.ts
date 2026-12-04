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
import { selectSeconds, selectWin, type WinView } from '../core/game/selectors'
import { STATS_TEXT, statsView, winStatsText } from '../core/text/stats'
import { watch } from '../runtime/signals'
import type { StatsStore } from '../runtime/stats'
import type { Store } from '../runtime/store'
import { bindDialog } from './dialog'
import { Disposer, required, sameOrNull, setHidden, setText } from './dom'
import type { Toaster } from './toast'

/** The page facts the statistics UI needs, replaceable in a test. */
export interface StatsPorts {
  readonly store: StatsStore
  /** The player's local calendar day, read each time it matters. */
  readonly today: () => string
  /** Hands a text file to the player, by a temporary link unless a test says otherwise. */
  readonly download?: (name: string, text: string) => void
}

/** The statistics dialog, which opens on demand. */
export interface StatsDialog {
  readonly open: () => void
  readonly dispose: () => void
}

export const EXPORT_FILE = 'wasudoku-statistics.json'

const MIME_JSON = 'application/json'

/** Saves text as a file through a temporary link, which works offline in every engine. */
export function downloadText(doc: Document, name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: MIME_JSON }))
  const link = doc.createElement('a')
  link.href = url
  link.download = name
  doc.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 0)
}

function renderStats(doc: Document, store: StatsStore, today: string): void {
  const set = (selector: string, value: string): void => {
    setText(required(doc, selector, HTMLElement), value)
  }
  const view = statsView(store.stats(), today)
  set('[data-stat="current"]', view.current)
  set('[data-stat="longest"]', view.longest)
  set('[data-stat="daily"]', view.daily)
  for (const { level, ...cells } of view.rows) {
    for (const [cell, value] of Object.entries(cells)) {
      set(`[data-level="${level}"] [data-cell="${cell}"]`, value)
    }
  }
}

/** Binds the statistics dialog with its export and import, and the win dialog's line on them. */
export function bindStatsDialog(
  doc: Document,
  store: Store,
  ports: StatsPorts,
  toaster: Pick<Toaster, 'show' | 'raise'>,
): StatsDialog {
  const disposer = new Disposer()
  const dialog = bindDialog(required(doc, '#stats-dialog', HTMLDialogElement), {
    onOpen: toaster.raise,
  })
  disposer.add(dialog.dispose)
  const show = (): void => {
    renderStats(doc, ports.store, ports.today())
  }
  disposer.add(watch(show))

  const say = (message: string, tone: 'success' | 'error'): void => {
    toaster.show(message, { id: 'stats', tone })
  }
  const download =
    ports.download ??
    ((name, text) => {
      downloadText(doc, name, text)
    })
  disposer.on(required(doc, '[data-action="export-stats"]', HTMLElement), 'click', () => {
    download(EXPORT_FILE, ports.store.exportText())
    say(STATS_TEXT.exported, 'success')
  })
  const file = required(doc, '#stats-file', HTMLInputElement)
  disposer.on(required(doc, '[data-action="import-stats"]', HTMLElement), 'click', () => {
    file.click()
  })
  disposer.on(file, 'change', () => {
    const chosen = file.files?.[0]
    file.value = ''
    if (chosen === undefined) return
    chosen.text().then(
      (content) => {
        const ok = ports.store.importText(content)
        say(ok ? STATS_TEXT.imported : STATS_TEXT.importFailed, ok ? 'success' : 'error')
      },
      () => {
        say(STATS_TEXT.importFailed, 'error')
      },
    )
  })

  const line = required(doc, '#win-stats', HTMLElement)
  const won = store.select(selectWin, sameOrNull<WinView>())
  const seconds = store.select(selectSeconds)
  disposer.add(
    watch(() => {
      const win = won()
      const summary = win === null ? '' : winStatsText(win, ports.store.stats(), seconds())
      setText(line, summary)
      setHidden(line, summary === '')
    }),
  )
  return {
    open: () => {
      show()
      dialog.open()
    },
    dispose: disposer.dispose,
  }
}
