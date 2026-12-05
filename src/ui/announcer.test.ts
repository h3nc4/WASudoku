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

import { A11Y } from '../core/text/a11y'
import { mountPage, playing } from '../test/app-page'
import { bindStateAnnouncer } from './announcer'

const announcer = () => document.getElementById('announcer')!

describe('bindStateAnnouncer', () => {
  let dispose: () => void = () => undefined

  beforeEach(() => {
    mountPage()
  })

  afterEach(() => {
    dispose()
    vi.unstubAllGlobals()
  })

  function start() {
    const test = playing()
    dispose = bindStateAnnouncer(document, test.store)
    return test
  }

  it('says nothing for the state the page opens with', () => {
    start()
    expect(announcer()).toBeEmptyDOMElement()
  })

  it('speaks a pause and the resume that follows', () => {
    const { store } = start()
    store.dispatch({ type: 'pause' })
    expect(announcer()).toHaveTextContent(A11Y.announce.paused)
    store.dispatch({ type: 'resume' })
    expect(announcer()).toHaveTextContent(A11Y.announce.resumed)
  })

  it('speaks each input mode as the keys cycle through them', () => {
    const { store } = start()
    store.dispatch({ type: 'cycleMode' })
    expect(announcer()).toHaveTextContent(A11Y.announce.mode.candidate)
    store.dispatch({ type: 'cycleMode' })
    expect(announcer()).toHaveTextContent(A11Y.announce.mode.center)
    store.dispatch({ type: 'cycleMode' })
    expect(announcer()).toHaveTextContent(A11Y.announce.mode.normal)
  })
})
