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
import { selectControls, selectGeneratingDaily } from '../core/game/selectors'
import { dailyView } from '../core/text/daily'
import { watch } from '../runtime/signals'
import type { Store } from '../runtime/store'
import { all, Disposer, required, setAttr, setHidden, setText } from './dom'
import type { StatsPorts } from './stats'

/** Keeps every daily puzzle entry on the page current: its level, whether the day is done and whether it is busy. */
export function bindDaily(doc: Document, store: Store, ports: StatsPorts): () => void {
  const disposer = new Disposer()
  const entries = all(doc, '[data-action="daily"]', HTMLButtonElement)
  const allowed = store.select((state) => selectControls(state).newPuzzle)
  const generating = store.select(selectGeneratingDaily)

  const refresh = (): void => {
    const view = dailyView(ports.store.stats(), ports.today())
    for (const entry of entries) {
      setText(required(entry, '[data-daily-label]', HTMLElement), view.label)
      setHidden(required(entry, '[data-daily-done]', HTMLElement), !view.done)
      setAttr(entry, 'aria-busy', generating() ? 'true' : undefined)
      entry.disabled = !allowed()
    }
  }
  disposer.add(watch(refresh))
  // The menu reads the day as it opens, since midnight can pass with the page open.
  disposer.on(required(doc, '#new-menu', HTMLElement), 'toggle', refresh)
  return disposer.dispose
}
