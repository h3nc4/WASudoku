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
/// <reference types="node" />

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { EMPTY_STATS } from '../game/stats'
import {
  migrate,
  type Migration,
  readStats,
  STATS_FORMAT,
  STATS_KEY,
  STATS_VERSION,
  writeStats,
} from './stats'

interface GoldenStats {
  readonly label: string
  readonly text: string
  readonly export: string
}

// What this build writes, kept so a later build must read it and a change of format must migrate it.
const GOLDEN: { readonly stats: readonly GoldenStats[] } = JSON.parse(
  readFileSync(resolve('src/core/codec/golden/stats.json'), 'utf8'),
) as { stats: GoldenStats[] }

const parsed = (text: string) => {
  const loaded = readStats(text)
  if (loaded.status !== 'ok') throw new Error(`${loaded.status}: ${JSON.stringify(loaded)}`)
  return loaded.value
}

const edit = (change: (raw: Record<string, unknown>) => void): string => {
  const raw = JSON.parse(GOLDEN.stats[0]?.text ?? '') as Record<string, unknown>
  change(raw)
  return JSON.stringify(raw)
}

describe('the statistics format', () => {
  it('lives under its own key, which no game key shares', () => {
    expect(STATS_KEY).toBe('wasudoku.stats')
    expect([STATS_FORMAT, STATS_VERSION]).toEqual(['wasudoku-stats', 1])
  })

  it.each(GOLDEN.stats.map((entry) => [entry.label, entry] as const))(
    'reads %s and writes it back byte for byte, stored and exported',
    (_label, entry) => {
      const stats = parsed(entry.text)
      expect(writeStats(stats)).toBe(entry.text)
      expect(writeStats(stats, 2)).toBe(entry.export)
      expect(parsed(entry.export)).toEqual(stats)
    },
  )

  it('reads a fresh install as the empty statistics', () => {
    expect(parsed(GOLDEN.stats[1]?.text ?? '')).toEqual(EMPTY_STATS)
    expect(writeStats(EMPTY_STATS)).toBe(GOLDEN.stats[1]?.text)
  })

  it('keeps what a played set holds', () => {
    const stats = parsed(GOLDEN.stats[0]?.text ?? '')
    expect(stats.levels.easy).toEqual({
      solved: 3,
      bestSeconds: 95,
      totalSeconds: 410,
      mistakes: 2,
      hints: 1,
    })
    expect(stats.days).toEqual(['2026-11-30', '2026-12-01', '2026-12-03'])
    expect(stats.lastWin).toHaveLength(81)
  })
})

describe('readStats', () => {
  it('calls missing and empty text absent', () => {
    expect(readStats(null)).toEqual({ status: 'absent' })
    expect(readStats('')).toEqual({ status: 'absent' })
  })

  it.each([
    ['not json', '{'],
    ['an array', '[]'],
    ['a number', '7'],
    ['another file', '{"timer":1,"mistakes":0}'],
    ['a version of text', edit((raw) => (raw['version'] = '1'))],
    ['version zero', edit((raw) => (raw['version'] = 0))],
    ['a fractional version', edit((raw) => (raw['version'] = 1.5))],
    ['a future version', edit((raw) => (raw['version'] = 2))],
    ['levels as a list', edit((raw) => (raw['levels'] = []))],
    ['a level as text', edit((raw) => (raw['levels'] = { easy: 'x' }))],
    [
      'a negative count',
      edit(
        (raw) =>
          (raw['levels'] = {
            easy: { solved: -1, bestSeconds: null, totalSeconds: 0, mistakes: 0, hints: 0 },
          }),
      ),
    ],
    [
      'a missing count',
      edit(
        (raw) =>
          (raw['levels'] = {
            easy: { solved: 1, bestSeconds: null, totalSeconds: 0, mistakes: 0 },
          }),
      ),
    ],
    [
      'a best time of text',
      edit(
        (raw) =>
          (raw['levels'] = {
            easy: { solved: 1, bestSeconds: 'fast', totalSeconds: 0, mistakes: 0, hints: 0 },
          }),
      ),
    ],
    [
      'a fractional count',
      edit(
        (raw) =>
          (raw['levels'] = {
            easy: { solved: 1.5, bestSeconds: null, totalSeconds: 0, mistakes: 0, hints: 0 },
          }),
      ),
    ],
    ['days as text', edit((raw) => (raw['days'] = 'today'))],
    ['a day that is no date', edit((raw) => (raw['days'] = ['2026-12-03', '2026-02-30']))],
    ['a last win that is no board', edit((raw) => (raw['lastWin'] = 'abc'))],
    ['a last win of a number', edit((raw) => (raw['lastWin'] = 7))],
  ])('calls %s corrupt', (_label, text) => {
    expect(readStats(text).status).toBe('corrupt')
  })

  it('reads a missing section as empty, so an older or trimmed file still loads', () => {
    const text = JSON.stringify({ format: STATS_FORMAT, version: 1 })
    expect(parsed(text)).toEqual(EMPTY_STATS)
    const noLast = JSON.stringify({ format: STATS_FORMAT, version: 1, lastWin: null })
    expect(parsed(noLast).lastWin).toBeNull()
  })

  it('sorts the days and drops a repeated one', () => {
    const text = edit((raw) => (raw['days'] = ['2026-12-03', '2026-12-01', '2026-12-03']))
    expect(parsed(text).days).toEqual(['2026-12-01', '2026-12-03'])
  })

  it('keeps a missing level at zero while reading the rest', () => {
    const text = edit(
      (raw) =>
        (raw['levels'] = {
          hard: { solved: 1, bestSeconds: 5, totalSeconds: 5, mistakes: 0, hints: 0 },
        }),
    )
    const stats = parsed(text)
    expect(stats.levels.hard.solved).toBe(1)
    expect(stats.levels.easy.solved).toBe(0)
  })
})

describe('migrate', () => {
  const raw = { format: STATS_FORMAT, version: 1, levels: {} }
  const addNote: Migration = (record) => ({ ...record, note: 'v2' })
  const renameNote: Migration = ({ note, ...rest }) => ({ ...rest, remark: note })

  it('returns a record already at the target with its version set', () => {
    expect(migrate(raw, {}, 1)).toEqual(raw)
  })

  it('runs each step from the stored version up to the target, in order', () => {
    expect(migrate(raw, { 1: addNote, 2: renameNote }, 3)).toEqual({
      ...raw,
      version: 3,
      remark: 'v2',
    })
    expect(migrate({ ...raw, version: 2, note: 'kept' }, { 1: addNote, 2: renameNote }, 3)).toEqual(
      {
        ...raw,
        version: 3,
        remark: 'kept',
      },
    )
  })

  it('refuses a version it has no step for, and one from a newer build', () => {
    expect(() => migrate(raw, {}, 2)).toThrow('No migration from stats version 1')
    expect(() => migrate({ ...raw, version: 4 }, { 1: addNote }, 3)).toThrow('newer version')
  })

  it.each([undefined, 'x', 0, -2, 1.2])('refuses a version of %j', (version) => {
    expect(() => migrate({ ...raw, version }, {}, 1)).toThrow('Bad stats version')
  })
})
