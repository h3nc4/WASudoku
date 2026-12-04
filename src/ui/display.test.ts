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

import { pageStorage } from '../runtime/storage'
import { mountPage } from '../test/app-page'
import { bindDisplayMenu } from './display'
import { DISPLAY_OPTIONS } from './theme'

const root = document.documentElement
// The browser runner frames each test, which stores in sessionStorage as the page does.
const saved = pageStorage(globalThis)
const item = (option: string) =>
  document.querySelector<HTMLElement>(`#display-menu [data-option="${option}"]`)!
const storage = (key: string, newValue: string | null) => {
  window.dispatchEvent(new StorageEvent('storage', { key, newValue }))
}

describe('bindDisplayMenu', () => {
  let dispose: () => void = () => undefined

  beforeEach(() => {
    mountPage()
    delete root.dataset['contrast']
    delete root.dataset['highlight']
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => {
    dispose()
    delete root.dataset['contrast']
    delete root.dataset['highlight']
    vi.unstubAllGlobals()
  })

  it('is a menu of two checkboxes, off until chosen', () => {
    dispose = bindDisplayMenu(document)
    expect(document.getElementById('display-button')).toHaveAccessibleName('Display options')
    expect(document.getElementById('display-menu')).toHaveAttribute('role', 'menu')
    expect(item('contrast')).toHaveAttribute('role', 'menuitemcheckbox')
    expect(item('contrast')).toHaveAttribute('aria-checked', 'false')
    expect(item('highlight')).toHaveAttribute('aria-checked', 'false')
  })

  it('opens already checked for an option the head script set', () => {
    root.dataset['contrast'] = 'high'
    dispose = bindDisplayMenu(document)
    expect(item('contrast')).toHaveAttribute('aria-checked', 'true')
    expect(item('highlight')).toHaveAttribute('aria-checked', 'false')
  })

  it('closes the menu once an item is chosen, since a checkbox item counts as one', () => {
    dispose = bindDisplayMenu(document)
    const menu = document.getElementById('display-menu')!
    menu.showPopover()
    expect(menu).toHaveAttribute('data-popover-open')
    item('contrast').click()
    expect(menu).not.toHaveAttribute('data-popover-open')
    expect(root.dataset['contrast']).toBe('high')
  })

  it('flips the option under a click, stores it, and ignores a click between the items', () => {
    dispose = bindDisplayMenu(document)
    item('highlight').click()
    expect(root.dataset['highlight']).toBe('safe')
    expect(item('highlight')).toHaveAttribute('aria-checked', 'true')
    expect(saved.getItem(DISPLAY_OPTIONS.highlight.key)).toBe('safe')
    document.getElementById('display-menu')!.click()
    expect(root.dataset['highlight']).toBe('safe')
    item('highlight').click()
    expect(root.dataset['highlight']).toBeUndefined()
    expect(item('highlight')).toHaveAttribute('aria-checked', 'false')
  })

  it('follows a choice made in another tab, and ignores a key that is not its own', () => {
    dispose = bindDisplayMenu(document)
    storage(DISPLAY_OPTIONS.contrast.key, 'high')
    expect(root.dataset['contrast']).toBe('high')
    expect(item('contrast')).toHaveAttribute('aria-checked', 'true')
    storage(DISPLAY_OPTIONS.contrast.key, 'normal')
    expect(root.dataset['contrast']).toBeUndefined()
    storage(DISPLAY_OPTIONS.contrast.key, null)
    storage('other', 'high')
    expect(root.dataset['contrast']).toBeUndefined()
  })

  it('stops following once disposed', () => {
    dispose = bindDisplayMenu(document)
    dispose()
    storage(DISPLAY_OPTIONS.contrast.key, 'high')
    expect(root.dataset['contrast']).toBeUndefined()
  })

  it('binds a document without a window', () => {
    const page = document.implementation.createHTMLDocument()
    page.body.innerHTML = `<button popovertarget="display-menu"></button><div id="display-menu" popover><button data-option="contrast"></button><button data-option="highlight"></button></div>`
    expect(() => {
      bindDisplayMenu(page)()
    }).not.toThrow()
  })
})
