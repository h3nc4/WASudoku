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

import type { Analysis } from '../core/game/selectors'
import {
  answerAnalysis,
  answerValidation,
  type Harness,
  harness,
  mountPage,
  playing,
  PUZZLE,
  solvedExcept,
  stepOf,
  typePuzzle,
} from '../test/app-page'
import { bindAnalysis } from './analysis'
import { fillBlock, renderAnalysis } from './analysis-view'

const dialog = () => document.getElementById('analysis-dialog') as HTMLDialogElement | null
const block = (id: string) => document.getElementById(id) as HTMLElement
const single = stepOf('NakedSingle')
const pair = stepOf('NakedPair')
const analysis = (overrides: Partial<Analysis> = {}): Analysis => ({
  counts: [
    { technique: 'NakedSingle', count: 2 },
    { technique: 'NakedPair', count: 1 },
  ],
  hardest: 'NakedPair',
  score: 50,
  beyondLogic: false,
  ...overrides,
})

/** Types the puzzle into the entering grid, then validates it. */
function typeAndValidate(test: Harness): void {
  typePuzzle(test)
  test.store.dispatch({ type: 'validate' })
  answerValidation(test)
}

describe('renderAnalysis', () => {
  let root: HTMLElement

  beforeEach(() => {
    mountPage()
    root = document.createElement('section')
    fillBlock(root)
  })

  it('shows the score, the hardest step and each technique with its count', () => {
    renderAnalysis(document, root, analysis())
    expect(root.hidden).toBe(false)
    expect(root.querySelector('[data-score]')).toHaveTextContent('50')
    expect(root.querySelector('[data-hardest]')).toHaveTextContent('Naked Pair')
    expect([...root.querySelectorAll('[data-counts] li')].map((li) => li.textContent)).toEqual([
      'Naked Single × 2',
      'Naked Pair × 1',
    ])
    expect((root.querySelector('[data-beyond]') as HTMLElement).hidden).toBe(true)
  })

  it('flags a puzzle beyond logic and marks its score as a lower bound', () => {
    renderAnalysis(
      document,
      root,
      analysis({ counts: [{ technique: 'NakedSingle', count: 1 }], score: 10, beyondLogic: true }),
    )
    expect(root.querySelector('[data-score]')).toHaveTextContent('at least 10')
    expect(root.querySelector('[data-hardest]')).toHaveTextContent('Backtracking search')
    expect((root.querySelector('[data-beyond]') as HTMLElement).hidden).toBe(false)
  })

  it('hides the block while there is no analysis', () => {
    renderAnalysis(document, root, analysis())
    renderAnalysis(document, root, null)
    expect(root.hidden).toBe(true)
  })
})

describe('bindAnalysis', () => {
  let dispose: () => void = () => undefined
  const onOpen = vi.fn()

  beforeEach(() => {
    mountPage()
    onOpen.mockClear()
  })

  afterEach(() => {
    dispose()
    vi.unstubAllGlobals()
  })

  it('leaves the page without the dialog, and the view unloaded, until a reading has something to show', () => {
    const test = harness()
    dispose = bindAnalysis(document, test.store, onOpen)
    expect(dialog()).toBeNull()
    expect(block('win-analysis').hidden).toBe(true)
  })

  it('fills the win dialog once the solver has read the puzzle won', async () => {
    const test = playing(solvedExcept(2))
    dispose = bindAnalysis(document, test.store, onOpen)
    test.store.dispatch({ type: 'select', index: 2 as never })
    test.store.dispatch({ type: 'digit', digit: 4 })
    expect(test.state().game.mode).toBe('won')
    expect(block('win-analysis').hidden).toBe(true)
    expect(test.solver.calls.at(-1)?.options?.lane).toBe('background')
    answerAnalysis(test, [single, pair])
    await vi.waitFor(() => {
      expect(block('win-analysis').hidden).toBe(false)
    })
    expect(block('win-analysis').querySelector('[data-score]')).toHaveTextContent('at least 40')
    expect(dialog()?.open).toBe(false)
  })

  it('opens after a typed-in puzzle is read, and closing it dismisses the analysis', async () => {
    const test = harness()
    dispose = bindAnalysis(document, test.store, onOpen)
    typeAndValidate(test)
    expect(dialog()).toBeNull()
    answerAnalysis(test, [single])
    expect(test.state().game).toMatchObject({ mode: 'playing', paused: true })
    await vi.waitFor(() => {
      expect(dialog()?.open).toBe(true)
    })
    expect(onOpen).toHaveBeenCalled()
    dialog()?.close('start')
    expect(test.state().reading?.seen).toBe(true)
    expect(test.state().game).toMatchObject({ mode: 'playing', paused: false })
  })

  it.each([
    [
      'pasted',
      (test: Harness) => {
        test.store.dispatch({ type: 'enterCustom' })
        test.store.dispatch({ type: 'paste', text: PUZZLE })
        test.store.dispatch({ type: 'validate' })
        answerValidation(test)
      },
    ],
    [
      'opened from a link',
      (test: Harness) => {
        test.store.dispatch({ type: 'opened', search: `?p=${PUZZLE}`, href: 'https://a.test/' })
        test.store.dispatch({ type: 'acceptOffer' })
        answerValidation(test)
      },
    ],
  ])('stays shut and keeps the clock running for a puzzle %s', async (_, arrive) => {
    const test = harness()
    dispose = bindAnalysis(document, test.store, onOpen)
    arrive(test)
    answerAnalysis(test, [single])
    expect(test.state().game).toMatchObject({ mode: 'playing', paused: false })
    await Promise.resolve()
    expect(dialog()).toBeNull()
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('stays shut for a puzzle that was not typed in', () => {
    const test = playing()
    dispose = bindAnalysis(document, test.store, onOpen)
    answerAnalysis(test, [single])
    expect(dialog()).toBeNull()
  })

  it('removes the dialog and drops a view still loading when it is disposed', async () => {
    const test = harness()
    const early = bindAnalysis(document, test.store, onOpen)
    typeAndValidate(test)
    answerAnalysis(test, [single])
    early()
    await Promise.resolve()
    await Promise.resolve()
    expect(dialog()).toBeNull()
    dispose = bindAnalysis(document, test.store, onOpen)
    await vi.waitFor(() => {
      expect(dialog()?.open).toBe(true)
    })
    dispose()
    expect(dialog()).toBeNull()
  })
})
