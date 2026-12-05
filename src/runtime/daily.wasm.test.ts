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
// @vitest-environment node
/// <reference types="node" />

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { bindWire } from '../core/codec/abi'
import { decodeGenerate } from '../core/codec/wire'
import { dailySpec } from '../core/daily'
import { cellsToString } from './results'

// Runs the built crate, so this suite needs `npm run wasm:build:dev` first, as `npm run test` does.
const WASM_PATH = resolve('src/wasudoku-wasm/pkg/wasudoku_wasm.wasm')
// Seeded generation runs on the unoptimized dev build, where expert has taken over 6 s on a loaded machine.
const GENERATE_TIMEOUT_MS = 60_000

interface GoldenDay {
  readonly day: string
  readonly difficulty: string
  readonly seed: number
  readonly puzzle: string
  readonly solution: string
}

// A week of daily puzzles as the generator made them. A change to the generator, its random source or
// the grading that alters one of these has changed what every player sees on that day.
const GOLDEN: readonly GoldenDay[] = JSON.parse(
  readFileSync(resolve('src/core/codec/golden/daily.json'), 'utf8'),
) as GoldenDay[]

const wire = bindWire(
  new WebAssembly.Instance(new WebAssembly.Module(readFileSync(WASM_PATH)), {}).exports,
)

function made(day: string): { puzzle: string; solution: string } {
  const spec = dailySpec(day)
  if (spec === null || wire === null) throw new Error(`no daily for ${day}`)
  const decoded = decodeGenerate(wire.generate(spec.difficulty, spec.seed))
  if (!decoded.ok || decoded.result.kind !== 'generated') throw new Error(`no puzzle for ${day}`)
  return {
    puzzle: cellsToString(decoded.result.puzzle),
    solution: cellsToString(decoded.result.solution),
  }
}

describe('the daily puzzles of fixed days', () => {
  it.each(GOLDEN.map((entry) => [entry.day, entry] as const))(
    'give %s the puzzle the golden file holds',
    (_day, entry) => {
      const { puzzle, solution } = made(entry.day)
      expect({ puzzle, solution }).toEqual({ puzzle: entry.puzzle, solution: entry.solution })
    },
    GENERATE_TIMEOUT_MS,
  )

  it('repeat for a day, so everyone gets one puzzle', () => {
    const [{ day }] = GOLDEN as [GoldenDay]
    expect(made(day)).toEqual(made(day))
  })

  it('differ from one day to the next', () => {
    const puzzles = new Set(GOLDEN.map(({ puzzle }) => puzzle))
    expect(puzzles.size).toBe(GOLDEN.length)
  })

  it('hold one solution each, every clue matching it', () => {
    for (const { puzzle, solution } of GOLDEN) {
      expect(Array.from(puzzle).every((c, i) => c === '.' || c === solution[i])).toBe(true)
    }
  })
})
