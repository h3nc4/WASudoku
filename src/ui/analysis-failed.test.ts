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
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  answerAnalysis,
  answerValidation,
  harness,
  mountPage,
  stepOf,
  typePuzzle,
} from '../test/app-page'
import { bindAnalysis } from './analysis'

vi.mock('./analysis-view', () => {
  throw new Error('chunk failed to load')
})

describe('bindAnalysis when the view cannot load', () => {
  beforeEach(() => {
    mountPage()
  })

  it('resumes the clock it paused, so the player is not left waiting on a dialog', async () => {
    const test = harness()
    const dispose = bindAnalysis(document, test.store, vi.fn())
    typePuzzle(test)
    test.store.dispatch({ type: 'validate' })
    answerValidation(test)
    answerAnalysis(test, [stepOf('NakedSingle')])
    await vi.waitFor(() => {
      expect(test.state().game).toMatchObject({ mode: 'playing', paused: false })
    })
    expect(test.state().reading?.seen).toBe(true)
    dispose()
  })
})
