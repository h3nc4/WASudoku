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

import { dailySpec, dayKeyOf, dayNumber, isDayKey, WEEK_DIFFICULTIES } from './daily'

interface GoldenDay {
  readonly day: string
  readonly difficulty: string
  readonly seed: number
}

// A week of the generator's own days, which runtime/daily.wasm.test.ts pins puzzle by puzzle.
const GOLDEN: readonly GoldenDay[] = JSON.parse(
  readFileSync(resolve('src/core/codec/golden/daily.json'), 'utf8'),
) as GoldenDay[]

describe('dayKeyOf', () => {
  it('writes the local calendar day, zero padded', () => {
    expect(dayKeyOf(new Date(2026, 11, 3, 23, 59))).toBe('2026-12-03')
    expect(dayKeyOf(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05')
    expect(dayKeyOf(new Date(987, 8, 9))).toBe('0987-09-09')
  })

  it('follows the local day, never the UTC one', () => {
    const lateEvening = new Date(2026, 11, 3, 22, 30)
    expect(dayKeyOf(lateEvening)).toBe('2026-12-03')
    const justAfterMidnight = new Date(2026, 11, 4, 0, 5)
    expect(dayKeyOf(justAfterMidnight)).toBe('2026-12-04')
  })
})

describe('dayNumber', () => {
  it('counts days from 1970-01-01, one apart for neighbours, across a month and a leap day', () => {
    expect(dayNumber('1970-01-01')).toBe(0)
    expect(dayNumber('1970-01-02')).toBe(1)
    expect(Number(dayNumber('2026-03-01')) - Number(dayNumber('2026-02-28'))).toBe(1)
    expect(Number(dayNumber('2028-03-01')) - Number(dayNumber('2028-02-28'))).toBe(2)
  })

  it.each([
    '2026-02-30',
    '2026-13-01',
    '2026-00-10',
    '2026-12-00',
    '2026-1-1',
    '26-12-03',
    ' 2026-12-03',
    '',
    7,
    null,
  ])('refuses %j', (key) => {
    expect(dayNumber(key)).toBeNull()
    expect(isDayKey(key)).toBe(false)
  })

  it('accepts a real day', () => {
    expect(isDayKey('2028-02-29')).toBe(true)
  })
})

describe('dailySpec', () => {
  it('climbs the week from easy on Monday to extreme on Sunday', () => {
    expect(WEEK_DIFFICULTIES).toEqual([
      'easy',
      'easy',
      'medium',
      'hard',
      'hard',
      'expert',
      'extreme',
    ])
    const week = [
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]
    expect(week.map((day) => dailySpec(day)?.difficulty)).toEqual(WEEK_DIFFICULTIES)
  })

  it('seeds a day with its own digits, one fixed number for everyone', () => {
    expect(dailySpec('2026-12-03')).toEqual({
      day: '2026-12-03',
      difficulty: 'hard',
      seed: 20261203,
    })
    expect(dailySpec('2027-01-09')?.seed).toBe(20270109)
  })

  it('matches the golden days, so the seed and level of a day never move silently', () => {
    expect(GOLDEN).toHaveLength(7)
    for (const { day, difficulty, seed } of GOLDEN) {
      expect(dailySpec(day)).toEqual({ day, difficulty, seed })
    }
  })

  it('keeps the same weekday pattern for every week', () => {
    const sundays = ['2026-01-04', '2026-06-07', '2027-02-14']
    expect(sundays.map((day) => dailySpec(day)?.difficulty)).toEqual([
      'extreme',
      'extreme',
      'extreme',
    ])
  })

  it('refuses what is no day', () => {
    expect(dailySpec('2026-02-30')).toBeNull()
    expect(dailySpec(undefined)).toBeNull()
  })

  it('keeps the weekday before 1970, where the day count turns negative', () => {
    expect(dailySpec('1969-12-31')?.difficulty).toBe('medium')
    expect(dailySpec('1969-12-28')?.difficulty).toBe('extreme')
  })
})
