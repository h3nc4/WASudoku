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

import { closestTo, Disposer, required, setAttr } from './dom'
import { bindMenu } from './menu'
import { applyOption, DISPLAY_OPTIONS, type DisplayOption, isOptionOn, toggleOption } from './theme'

const OPTIONS: readonly DisplayOption[] = ['contrast', 'highlight']

const KNOWN = new Set<string | undefined>(OPTIONS)

const isOption = (value: string | undefined): value is DisplayOption => KNOWN.has(value)

/** Binds the display menu, whose checkbox items are the options, and follows a choice made in another tab. */
export function bindDisplayMenu(doc: Document): () => void {
  const menu = required(doc, '#display-menu', HTMLElement)
  const items = OPTIONS.map((option) => ({
    option,
    item: required(menu, `[data-option="${option}"]`, HTMLElement),
  }))
  const disposer = new Disposer()
  disposer.add(bindMenu(menu).dispose)

  const sync = () => {
    for (const { option, item } of items)
      setAttr(item, 'aria-checked', String(isOptionOn(doc, option)))
  }
  sync()

  disposer.on(menu, 'click', (event) => {
    const option = closestTo(event, '[data-option]')?.dataset['option']
    if (!isOption(option)) return
    toggleOption(doc, option)
    sync()
  })

  doc.defaultView?.addEventListener(
    'storage',
    (event) => {
      const option = OPTIONS.find((name) => DISPLAY_OPTIONS[name].key === event.key)
      if (option === undefined || event.newValue === null) return
      applyOption(doc, option, event.newValue === DISPLAY_OPTIONS[option].on)
      sync()
    },
    { signal: disposer.signal },
  )
  return disposer.dispose
}
