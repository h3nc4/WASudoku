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
import { selectCustomAnalysis, selectWinAnalysis } from '../core/game/selectors'
import { watch } from '../runtime/signals'
import type { Store } from '../runtime/store'

/** Loads the analysis view once a reading has something to show, and lets the game go on if it cannot load. */
export function bindAnalysis(doc: Document, store: Store, onOpen: () => void): () => void {
  const won = store.select(selectWinAnalysis)
  const typed = store.select(selectCustomAnalysis)
  let loading = false
  let disposed = false
  let unmount: (() => void) | null = null
  const stop = watch(() => {
    if (loading || (won() === null && typed() === null)) return
    loading = true
    import('./analysis-view').then(
      (view) => {
        if (!disposed) unmount = view.mountAnalysis(doc, store, onOpen)
      },
      () => {
        loading = false
        store.dispatch({ type: 'dismissAnalysis' })
      },
    )
  })
  return () => {
    disposed = true
    stop()
    unmount?.()
  }
}
