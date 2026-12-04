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

import { lookup } from './geometry'
import type { Difficulty } from './pool'

/** A calendar day as the player's own clock shows it, "2026-12-03". */
export type DayKey = string

const KEY = /^(\d{4})-(\d{2})-(\d{2})$/
const MS_PER_DAY = 86_400_000
const FIELD_WIDTH = 2
const YEAR_WIDTH = 4
const DAYS_PER_WEEK = 7
const YEAR_STRIDE = 10_000
const MONTH_STRIDE = 100
/** 1970-01-01, day zero of `dayNumber`, was a Thursday, three days after a Monday. */
const EPOCH_WEEKDAY = 3

const pad = (value: number, width: number): string => String(value).padStart(width, '0')

const keyOf = (year: number, month: number, day: number): DayKey =>
  `${pad(year, YEAR_WIDTH)}-${pad(month, FIELD_WIDTH)}-${pad(day, FIELD_WIDTH)}`

/** The local calendar day of a date, never the UTC one, so midnight changes the day where the player is. */
export const dayKeyOf = (date: Date): DayKey =>
  keyOf(date.getFullYear(), date.getMonth() + 1, date.getDate())

interface Parts {
  readonly year: number
  readonly month: number
  readonly day: number
}

/** The fields of a key, or null when it is not a real calendar day. */
function partsOf(key: unknown): Parts | null {
  const match = typeof key === 'string' ? KEY.exec(key) : null
  if (match === null) return null
  const parts = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day))
  const real =
    date.getUTCFullYear() === parts.year &&
    date.getUTCMonth() === parts.month - 1 &&
    date.getUTCDate() === parts.day
  return real ? parts : null
}

export const isDayKey = (key: unknown): key is DayKey => partsOf(key) !== null

const daysOf = ({ year, month, day }: Parts): number => Date.UTC(year, month - 1, day) / MS_PER_DAY

/** The days since 1970-01-01 of a key, or null when it is no day. Two keys a day apart differ by one. */
export function dayNumber(key: unknown): number | null {
  const parts = partsOf(key)
  return parts === null ? null : daysOf(parts)
}

/** The week climbs from easy on Monday to extreme on Sunday. */
export const WEEK_DIFFICULTIES: readonly Difficulty[] = [
  'easy',
  'easy',
  'medium',
  'hard',
  'hard',
  'expert',
  'extreme',
]

/** The generator input of a day, the same for everyone. */
export interface DailySpec {
  readonly day: DayKey
  readonly difficulty: Difficulty
  /** Year, month and day digits, 20261203, which the generator turns into one fixed puzzle. */
  readonly seed: number
}

/** The spec of a day, or null for a key that is no day. */
export function dailySpec(key: unknown): DailySpec | null {
  const parts = partsOf(key)
  if (parts === null) return null
  const weekday =
    (((daysOf(parts) + EPOCH_WEEKDAY) % DAYS_PER_WEEK) + DAYS_PER_WEEK) % DAYS_PER_WEEK
  return {
    day: keyOf(parts.year, parts.month, parts.day),
    difficulty: lookup(WEEK_DIFFICULTIES, weekday, 'easy'),
    seed: parts.year * YEAR_STRIDE + parts.month * MONTH_STRIDE + parts.day,
  }
}
