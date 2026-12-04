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

import { isDifficulty, selectControls, selectGenerating } from '../core/game/selectors'
import { type Address, shareEvent } from '../runtime/share-link'
import { watch } from '../runtime/signals'
import type { Store } from '../runtime/store'
import type { GameEvent } from './dialogs'
import { all, closestTo, Disposer, required, setAttr, setHidden } from './dom'
import { bindMenu } from './menu'

/** The event a new-puzzle button stands for, from its data-difficulty or data-action. */
export function newPuzzleEvent(button: HTMLElement, today: () => string): GameEvent | null {
  const difficulty = button.dataset['difficulty']
  if (isDifficulty(difficulty)) return { type: 'newGame', difficulty }
  switch (button.dataset['action']) {
    case 'custom':
      return { type: 'enterCustom' }
    case 'daily':
      return { type: 'daily', day: today() }
    default:
      return null
  }
}

/** The share and new puzzle menus, and the selection screen's buttons. */
export function bindMenus(
  doc: Document,
  store: Store,
  address: Address,
  startOver: (event: GameEvent) => void,
  paste: () => void,
  today: () => string,
): () => void {
  const disposer = new Disposer()
  const share = required(doc, '#share-menu', HTMLElement)
  const fresh = required(doc, '#new-menu', HTMLElement)
  disposer.add(bindMenu(share).dispose)
  disposer.add(bindMenu(fresh).dispose)

  disposer.on(share, 'click', (event) => {
    const action = closestTo(event, '[data-action]')?.dataset['action']
    if (action === 'copy-link') store.dispatch(shareEvent(address))
    if (action === 'copy-text') store.dispatch({ type: 'export' })
    if (action === 'paste') paste()
  })

  disposer.on(fresh, 'click', (event) => {
    const item = closestTo(event, '[role="menuitem"]')
    const chosen = item === null ? null : newPuzzleEvent(item, today)
    if (chosen !== null) startOver(chosen)
  })

  const screen = required(doc, '#selection-screen', HTMLElement)
  disposer.on(screen, 'click', (event) => {
    const button = closestTo(event, 'button')
    if (button?.dataset['action'] === 'paste') {
      paste()
      return
    }
    const chosen = button === null ? null : newPuzzleEvent(button, today)
    if (chosen !== null) store.dispatch(chosen)
  })

  // A generate in flight disables every level, and the one it is for shows a spinner.
  const levels = all(screen, 'button[data-difficulty]', HTMLButtonElement)
  const allowed = store.select((state) => selectControls(state).newPuzzle)
  const generating = store.select(selectGenerating)
  disposer.add(
    watch(() => {
      const open = allowed()
      const level = generating()
      for (const button of levels) {
        const busy = level !== null && button.dataset['difficulty'] === level
        button.disabled = !open
        setAttr(button, 'aria-busy', busy ? 'true' : undefined)
        setHidden(required(button, '[data-spinner]', HTMLElement), !busy)
      }
    }),
  )
  return disposer.dispose
}
