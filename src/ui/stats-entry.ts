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
import { selectWin, selectWinRecord, type WinRecord, type WinView } from '../core/game/selectors'
import { STATS_TEXT } from '../core/text/stats'
import { watch } from '../runtime/signals'
import type { Store } from '../runtime/store'
import { Disposer, required, sameOrNull } from './dom'
import type { bindStatsDialog, StatsDialog, StatsPorts } from './stats'
import type { Toaster } from './toast'

type Loader = () => Promise<{ readonly bindStatsDialog: typeof bindStatsDialog }>

/** Counts each solved puzzle, and brings in the statistics dialog the first time a player needs it. */
export function bindStats(
  doc: Document,
  store: Store,
  ports: StatsPorts,
  toaster: Pick<Toaster, 'show' | 'raise'>,
  load: Loader = () => import('./stats'),
): () => void {
  const disposer = new Disposer()
  let loaded: Promise<StatsDialog | null> | null = null
  let stopped = false
  const dialog = (): Promise<StatsDialog | null> => {
    loaded ??= load().then(
      (module) => (stopped ? null : module.bindStatsDialog(doc, store, ports, toaster)),
      () => {
        loaded = null
        toaster.show(STATS_TEXT.loadFailed, { id: 'stats', tone: 'error' })
        return null
      },
    )
    return loaded
  }

  const record = store.select(selectWinRecord, sameOrNull<WinRecord>())
  const won = store.select(selectWin, sameOrNull<WinView>())
  disposer.add(
    watch(() => {
      const win = record()
      if (win !== null) ports.store.record(win)
    }),
  )
  disposer.add(
    watch(() => {
      if (won() !== null) void dialog()
    }),
  )
  disposer.on(required(doc, '#stats-button', HTMLElement), 'click', () => {
    void dialog().then((bound) => {
      bound?.open()
    })
  })
  return () => {
    stopped = true
    disposer.dispose()
    void loaded?.then((bound) => {
      bound?.dispose()
    })
  }
}
