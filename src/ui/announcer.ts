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

import { selectGrid, selectInputMode } from '../core/game/selectors'
import { A11Y } from '../core/text/a11y'
import { watch } from '../runtime/signals'
import type { Store } from '../runtime/store'
import { Disposer, required } from './dom'

/** Speaks a pause, a resume and a change of input mode through the page's status region. */
export function bindStateAnnouncer(doc: Document, store: Store): () => void {
  const region = required(doc, '#announcer', HTMLElement)
  const disposer = new Disposer()
  const paused = store.select((state) => selectGrid(state).paused)
  let wasPaused = paused()
  disposer.add(
    watch(() => {
      const now = paused()
      if (now !== wasPaused) region.textContent = now ? A11Y.announce.paused : A11Y.announce.resumed
      wasPaused = now
    }),
  )
  const mode = store.select(selectInputMode)
  let last = mode()
  disposer.add(
    watch(() => {
      const now = mode()
      if (now !== last) region.textContent = A11Y.announce.mode[now]
      last = now
    }),
  )
  return disposer.dispose
}
