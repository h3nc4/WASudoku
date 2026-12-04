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

import { harness, mountPage, pendingId, playing, savedGame } from '../test/app-page'
import { bindMenus, newPuzzleEvent } from './menus'

const ADDRESS = { search: '', href: 'https://wasudoku.h3nc4.com/' }
const today = () => '2026-12-03'
const item = (selector: string) => document.querySelector<HTMLElement>(selector)!

describe('newPuzzleEvent', () => {
  it('reads a difficulty or the custom action off a button', () => {
    const button = document.createElement('button')
    button.dataset['difficulty'] = 'hard'
    expect(newPuzzleEvent(button, today)).toEqual({ type: 'newGame', difficulty: 'hard' })
    button.dataset['difficulty'] = 'impossible'
    expect(newPuzzleEvent(button, today)).toBeNull()
    button.dataset['action'] = 'custom'
    expect(newPuzzleEvent(button, today)).toEqual({ type: 'enterCustom' })
    button.dataset['action'] = 'daily'
    expect(newPuzzleEvent(button, today)).toEqual({ type: 'daily', day: '2026-12-03' })
  })
})

describe('bindMenus', () => {
  let dispose: () => void = () => undefined
  const startOver = vi.fn()
  const paste = vi.fn()

  beforeEach(() => {
    mountPage()
    startOver.mockClear()
    paste.mockClear()
  })

  afterEach(() => {
    dispose()
    vi.unstubAllGlobals()
  })

  function start(test = playing()) {
    dispose = bindMenus(document, test.store, ADDRESS, startOver, paste, today)
    return test
  }

  it('copies a link or the board from the share menu', () => {
    const writeText = vi.fn(() => Promise.resolve())
    start(harness({ 'wasudoku.state.game': savedGame() }, { clipboard: { writeText } }))
    item('#share-menu [data-action="copy-link"]').click()
    expect(writeText).toHaveBeenLastCalledWith(
      expect.stringContaining('https://wasudoku.h3nc4.com/?p='),
    )
    item('#share-menu [data-action="copy-text"]').click()
    expect(writeText).toHaveBeenCalledTimes(2)
    item('#share-menu').click()
    expect(writeText).toHaveBeenCalledTimes(2)
  })

  it('prints the puzzle, or the puzzle with its solution, from the share menu', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined)
    start()
    const sheets = () => document.querySelectorAll('#print-root .sheet').length
    expect(item('#share-menu [data-action="print"]')).toHaveTextContent('Print puzzle')
    item('#share-menu [data-action="print"]').click()
    expect(sheets()).toBe(1)
    item('#share-menu [data-action="print-solution"]').click()
    expect(sheets()).toBe(2)
    expect(print).toHaveBeenCalledTimes(2)
    window.dispatchEvent(new Event('afterprint'))
    expect(document.getElementById('print-root')).toBeNull()
  })

  it('holds printing off without a puzzle, and the solution page without a solution', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined)
    const test = start(harness())
    const printItem = item('#share-menu [data-action="print"]') as HTMLButtonElement
    const solutionItem = item('#share-menu [data-action="print-solution"]') as HTMLButtonElement
    expect(printItem.disabled).toBe(true)
    expect(solutionItem.disabled).toBe(true)
    printItem.removeAttribute('disabled')
    printItem.click()
    expect(print).not.toHaveBeenCalled()
    expect(test.state().game.mode).toBe('selecting')
  })

  it('offers no page for a saved game without a solution, which resumes in entry', () => {
    const unsolved = JSON.stringify({ ...JSON.parse(savedGame()), solution: null })
    start(harness({ 'wasudoku.state.game': unsolved }))
    expect((item('#share-menu [data-action="print"]') as HTMLButtonElement).disabled).toBe(true)
    expect((item('#share-menu [data-action="print-solution"]') as HTMLButtonElement).disabled).toBe(
      true,
    )
  })

  it('starts over from the new puzzle menu with the item picked', () => {
    start()
    item('#new-menu [data-difficulty="expert"]').click()
    expect(startOver).toHaveBeenCalledWith({ type: 'newGame', difficulty: 'expert' })
    // The layout binding enables the custom entry outside the selection screen.
    item('#new-menu [data-action="custom"]').removeAttribute('disabled')
    item('#new-menu [data-action="custom"]').click()
    expect(startOver).toHaveBeenLastCalledWith({ type: 'enterCustom' })
    item('#new-menu [role="separator"]').click()
    expect(startOver).toHaveBeenCalledTimes(2)
  })

  it('pastes from the share menu and the selection screen without starting over', () => {
    start()
    item('#share-menu [data-action="paste"]').click()
    expect(paste).toHaveBeenCalledTimes(1)
    item('#paste-button').click()
    expect(paste).toHaveBeenCalledTimes(2)
    expect(startOver).not.toHaveBeenCalled()
  })

  it('starts a puzzle from the selection screen', () => {
    const test = start(harness())
    item('#selection-screen [data-difficulty="easy"]').click()
    expect(test.state().pending).toMatchObject({ task: 'generate', difficulty: 'easy' })
    item('#selection-screen h2').click()
    item('#custom-button').click()
    expect(test.state().game.mode).toBe('entering')
  })

  it('holds the levels while a puzzle generates, with a spinner on the one asked for', () => {
    const test = start(harness())
    const level = (name: string) =>
      document.querySelector<HTMLButtonElement>(`#selection-screen [data-difficulty="${name}"]`)!
    const spinner = (name: string) => level(name).querySelector<HTMLElement>('[data-spinner]')!
    expect(level('easy').disabled).toBe(false)
    expect(spinner('easy').hidden).toBe(true)
    level('easy').click()
    expect(level('expert').disabled).toBe(true)
    expect(level('easy')).toHaveAttribute('aria-busy', 'true')
    expect(spinner('easy').hidden).toBe(false)
    expect(level('expert')).not.toHaveAttribute('aria-busy')
    expect(spinner('expert').hidden).toBe(true)
    level('expert').click()
    expect(test.solver.calls).toHaveLength(1)
    test.store.dispatch({ type: 'failed', id: pendingId(test), reason: 'x' })
    expect(level('expert').disabled).toBe(false)
    expect(level('easy')).not.toHaveAttribute('aria-busy')
    expect(spinner('easy').hidden).toBe(true)
  })
})
