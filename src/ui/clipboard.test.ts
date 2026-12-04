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

import { describe, expect, it, vi } from 'vitest'

import { pasteFromClipboard } from './clipboard'

const PUZZLE = `12${'.'.repeat(79)}`
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

describe('pasteFromClipboard', () => {
  it('sends the clipboard text as a paste', async () => {
    const dispatch = vi.fn()
    const toast = vi.fn()
    pasteFromClipboard({ readText: () => Promise.resolve(PUZZLE) }, { dispatch }, toast)()
    await settle()
    expect(dispatch).toHaveBeenCalledWith({ type: 'paste', text: PUZZLE })
    expect(toast).not.toHaveBeenCalled()
  })

  it('says so when the browser has no clipboard', () => {
    const dispatch = vi.fn()
    const toast = vi.fn()
    pasteFromClipboard(undefined, { dispatch }, toast)()
    expect(toast).toHaveBeenCalledWith('clipboardUnavailable', 'error')
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('says so when the read is refused', async () => {
    const dispatch = vi.fn()
    const toast = vi.fn()
    pasteFromClipboard(
      { readText: () => Promise.reject(new Error('denied')) },
      { dispatch },
      toast,
    )()
    await settle()
    expect(toast).toHaveBeenCalledWith('pasteFailed', 'error')
    expect(dispatch).not.toHaveBeenCalled()
  })
})
