/*
 * Copyright (C) 2025-2026  Henrique Almeida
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

import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

/** Every colour pair a board cell can draw, computed from tokens.css by WCAG 2 relative luminance. */
const css = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8')
const board = readFileSync(new URL('../styles/board.css', import.meta.url), 'utf8')

type Rgba = readonly [number, number, number, number]
type Theme = 'light' | 'dark'

const TEXT = 4.5
const LARGE_TEXT = 3
const MARK = 3
const ENHANCED_TEXT = 7
const ENHANCED_MARK = 4.5

const block = (selector: string, from = 0): string => {
  const start = css.indexOf(`${selector} {`, from)
  expect(start, selector).toBeGreaterThanOrEqual(0)
  return css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start))
}

const declarations = (body: string): Map<string, string> =>
  new Map([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]))

/** Splits light-dark(a, b) at its top-level comma. */
const split = (value: string): Record<Theme, string> => {
  const inner = /^light-dark\((.*)\)$/.exec(value)?.[1]
  if (inner === undefined) return { light: value, dark: value }
  let depth = 0
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === '(') depth++
    else if (inner[i] === ')') depth--
    else if (inner[i] === ',' && depth === 0) {
      return { light: inner.slice(0, i).trim(), dark: inner.slice(i + 1).trim() }
    }
  }
  throw new Error(`no comma in ${value}`)
}

const parse = (value: string): Rgba => {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value)
  if (hex) return [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16), parseInt(hex[3]!, 16), 1]
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value)
  if (short)
    return [
      17 * parseInt(short[1]!, 16),
      17 * parseInt(short[2]!, 16),
      17 * parseInt(short[3]!, 16),
      1,
    ]
  const rgb = /^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/.exec(value)
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), Number(rgb[4] ?? 1)]
  throw new Error(`unparsed colour ${value}`)
}

const root = declarations(block(':root'))
const supports = css.indexOf('@supports not')
const fallback: Record<Theme, Map<string, string>> = {
  dark: declarations(block(':root', supports)),
  light: declarations(block(":root[data-theme='light']", supports)),
}

/** The display options that restyle the board: high contrast, and the color-blind-safe highlights. */
interface Variant {
  readonly name: string
  readonly high: boolean
  readonly safe: boolean
}

const VARIANTS: readonly Variant[] = [
  { name: 'default', high: false, safe: false },
  { name: 'safe', high: false, safe: true },
  { name: 'high', high: true, safe: false },
  { name: 'high and safe', high: true, safe: true },
]

interface Override {
  readonly attributes: ReadonlyMap<string, string>
  readonly values: Map<string, string>
}

// Every rule on the root that an attribute selects, in source order. A rule applies when each attribute
// it names holds, and a rule with more attributes beats one with fewer, as its specificity does.
const overrides: readonly Override[] = [
  ...css.matchAll(/^(:root(?:\[data-[a-z]+='[a-z]+'\])+) \{([^}]*)\}/gm),
].map((match) => ({
  attributes: new Map(
    [...match[1]!.matchAll(/\[data-([a-z]+)='([a-z]+)'\]/g)].map((m) => [m[1]!, m[2]!]),
  ),
  values: declarations(match[2]!),
}))

const holds = (override: Override, theme: Theme, variant: Variant): boolean =>
  [...override.attributes].every(([name, value]) => {
    if (name === 'theme') return value === theme
    if (name === 'contrast') return variant.high && value === 'high'
    return variant.safe && name === 'highlight' && value === 'safe'
  })

const applied = (theme: Theme, variant: Variant): Map<string, string> => {
  const values = new Map<string, string>()
  const rules = overrides
    .map((rule, order) => ({ rule, order }))
    .filter(({ rule }) => rule.attributes.has('contrast') || rule.attributes.has('highlight'))
    .filter(({ rule }) => holds(rule, theme, variant))
    .sort((x, y) => x.rule.attributes.size - y.rule.attributes.size || x.order - y.order)
  for (const { rule } of rules) for (const [name, value] of rule.values) values.set(name, value)
  return values
}

const token = (name: string, theme: Theme, variant: Variant = VARIANTS[0]!): Rgba => {
  const value = applied(theme, variant).get(name) ?? root.get(name)
  expect(value, name).toBeDefined()
  return parse(split(value!)[theme])
}

/** Translucent layers composited in order over the board's paper, rounded as the browser draws them. */
const fill = (layers: readonly string[], theme: Theme, variant: Variant): Rgba =>
  layers.reduce<Rgba>(
    (under, name) => {
      const [r, g, b, a] = token(name, theme, variant)
      const mix = (c: number, u: number) => Math.round(c * a + u * (1 - a))
      return [mix(r, under[0]), mix(g, under[1]), mix(b, under[2]), 1]
    },
    token('paper', theme, variant),
  )

const luminance = ([r, g, b]: Rgba): number => {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

const contrast = (a: Rgba, b: Rgba): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

// The highlighter paints over a selected target's stripes unless board.css clears them.
const targetStripes =
  /\.c\[aria-selected='true'\]\[data-target\] \{[^}]*background-image: none;/.test(board)
    ? []
    : ['solver-wash']

/** The tokens layered behind each cell state. A target's stripes alternate the solver wash with bare paper. */
const FILLS = {
  plain: [],
  peer: ['peer'],
  same: ['same'],
  selected: ['highlighter'],
  placed: ['solver-wash'],
  target: ['solver-wash'],
  'selected target': [...targetStripes, 'highlighter'],
} as const satisfies Record<string, readonly string[]>

type Fill = keyof typeof FILLS

interface Pair {
  readonly fg: string
  readonly role: string
  readonly on: readonly Fill[]
  readonly min: number
  readonly themes?: readonly Theme[]
}

// Notes never sit on the same-digit fill, which marks only filled cells, and a dark selected wrong cell drops its highlighter.
const PAIRS: readonly Pair[] = [
  { fg: 'ink', role: 'given digit', on: ['plain', 'peer', 'same', 'selected'], min: TEXT },
  { fg: 'pencil', role: 'player digit', on: ['plain', 'peer', 'selected'], min: TEXT },
  { fg: 'pencil', role: 'bold same digit', on: ['same'], min: LARGE_TEXT },
  { fg: 'error', role: 'wrong digit', on: ['plain', 'peer'], min: TEXT },
  { fg: 'error', role: 'wrong digit', on: ['selected'], min: TEXT, themes: ['light'] },
  { fg: 'error', role: 'bold wrong same digit', on: ['same'], min: LARGE_TEXT },
  { fg: 'solver', role: 'placed digit', on: ['placed'], min: TEXT },
  { fg: 'pencil', role: 'player digit', on: ['target', 'selected target'], min: TEXT },
  { fg: 'error', role: 'wrong digit', on: ['target'], min: TEXT },
  { fg: 'error', role: 'wrong digit', on: ['selected target'], min: TEXT, themes: ['light'] },
  {
    fg: 'note',
    role: 'note',
    on: ['plain', 'peer', 'selected', 'target', 'selected target'],
    min: TEXT,
  },
  {
    fg: 'note-struck',
    role: 'struck note',
    on: ['plain', 'peer', 'selected', 'target', 'selected target'],
    min: TEXT,
  },
  {
    fg: 'solver',
    role: 'strike line',
    on: ['plain', 'peer', 'selected', 'target', 'selected target'],
    min: MARK,
  },
  { fg: 'error', role: 'error X', on: ['plain', 'peer', 'same'], min: MARK },
  { fg: 'error', role: 'error X', on: ['selected'], min: MARK, themes: ['light'] },
  { fg: 'ink', role: 'selection ring', on: ['selected'], min: MARK },
  {
    fg: 'solver',
    role: 'cause and target ring',
    on: ['plain', 'peer', 'same', 'selected', 'target', 'selected target'],
    min: MARK,
  },
  ...['role-1', 'role-2', 'role-3'].map((fg) => ({
    fg,
    role: 'cause role ring',
    on: ['plain', 'peer', 'same', 'selected', 'target', 'selected target'] as const,
    min: MARK,
  })),
]

const THEMES: readonly Theme[] = ['light', 'dark']

/** High contrast asks for WCAG's enhanced 7:1 for text and 4.5:1 for a mark, over the usual 4.5 and 3. */
const required = (min: number, variant: Variant): number => {
  if (!variant.high) return min
  return min === TEXT ? ENHANCED_TEXT : min === MARK ? ENHANCED_MARK : min
}

const cases = VARIANTS.flatMap((variant) =>
  PAIRS.flatMap((pair) =>
    (pair.themes ?? THEMES).flatMap((theme) =>
      pair.on.map((on) => ({ ...pair, theme, on, variant, name: variant.name })),
    ),
  ),
)

describe('board contrast', () => {
  it.each(cases)(
    '$name $theme $role ($fg) on $on clears its minimum',
    ({ theme, fg, on, min, variant }) => {
      expect(
        contrast(token(fg, theme, variant), fill(FILLS[on], theme, variant)),
      ).toBeGreaterThanOrEqual(required(min, variant))
    },
  )

  it.each(THEMES)('the %s fallback for browsers without light-dark() matches', (theme) => {
    for (const [name, value] of root) {
      if (!value.startsWith('light-dark(')) continue
      expect(fallback[theme].get(name), name).toBe(split(value)[theme])
    }
  })
})

/** The page chrome, which high contrast also restyles. A control's border is a mark, not text. */
const CHROME: readonly { fg: string; bg: string; role: string; min: number }[] = [
  { fg: 'foreground', bg: 'background', role: 'body text', min: TEXT },
  { fg: 'card-foreground', bg: 'card', role: 'card text', min: TEXT },
  { fg: 'popover-foreground', bg: 'popover', role: 'menu text', min: TEXT },
  { fg: 'toast-foreground', bg: 'toast', role: 'toast text', min: TEXT },
  { fg: 'muted-foreground', bg: 'background', role: 'muted text', min: TEXT },
  { fg: 'muted-foreground', bg: 'muted', role: 'muted text on a muted fill', min: TEXT },
  { fg: 'secondary-foreground', bg: 'secondary', role: 'secondary button', min: TEXT },
  { fg: 'accent-foreground', bg: 'accent', role: 'hovered menu item', min: TEXT },
  { fg: 'primary-foreground', bg: 'primary', role: 'primary button', min: TEXT },
  { fg: 'destructive', bg: 'background', role: 'destructive text', min: TEXT },
  { fg: 'control-border', bg: 'background', role: 'control border', min: MARK },
  { fg: 'ring', bg: 'background', role: 'focus ring', min: MARK },
  { fg: 'grid-thick', bg: 'paper', role: 'box line', min: MARK },
]

describe('chrome contrast', () => {
  const rows = VARIANTS.flatMap((variant) =>
    THEMES.flatMap((theme) =>
      CHROME.map((pair) => ({ ...pair, variant, theme, name: variant.name })),
    ),
  )

  it.each(rows)(
    '$name $theme $role ($fg on $bg) clears its minimum',
    ({ fg, bg, min, theme, variant }) => {
      expect(contrast(token(fg, theme, variant), token(bg, theme, variant))).toBeGreaterThanOrEqual(
        required(min, variant),
      )
    },
  )

  it.each(
    VARIANTS.filter((variant) => variant.high).flatMap((variant) =>
      THEMES.map((theme) => ({ variant, theme })),
    ),
  )('the $variant.name $theme grid line clears 4.5:1 on the paper', ({ variant, theme }) => {
    expect(
      contrast(token('grid-thin', theme, variant), token('paper', theme, variant)),
    ).toBeGreaterThanOrEqual(ENHANCED_MARK)
  })
})

describe('the display option rules', () => {
  const owned = (override: Override) =>
    override.attributes.has('contrast') || override.attributes.has('highlight')

  it('give a light rule every token its dark rule sets, so no dark value shows in light', () => {
    for (const rule of overrides.filter(
      (candidate) => owned(candidate) && !candidate.attributes.has('theme'),
    )) {
      const light = overrides.find(
        (candidate) =>
          candidate.attributes.get('theme') === 'light' &&
          [...rule.attributes].every(([name, value]) => candidate.attributes.get(name) === value) &&
          candidate.attributes.size === rule.attributes.size + 1,
      )
      expect(light, [...rule.attributes].join()).toBeDefined()
      expect([...light!.values.keys()].sort()).toEqual([...rule.values.keys()].sort())
    }
  })

  it('keep the solver amber, and only the safe set moves it to blue', () => {
    for (const theme of THEMES) {
      const [r, , b] = token('solver', theme, VARIANTS[1])
      expect(b).toBeGreaterThan(r)
      const [ar, , ab] = token('solver', theme, VARIANTS[0])
      expect(ar).toBeGreaterThan(ab)
    }
  })
})

// Brettel and Machado's matrices for the three dichromacies, applied to linear RGB.
const DICHROMACY = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
} as const

const linear = (c: number): number => {
  const s = c / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

/** CIELAB of an sRGB colour as a dichromat sees it, for a distance the eye can judge. */
function seen([r, g, b]: Rgba, matrix: readonly (readonly number[])[]): [number, number, number] {
  const lin = [linear(r), linear(g), linear(b)]
  const [sr, sg, sb] = matrix.map((row) =>
    Math.min(
      1,
      Math.max(
        0,
        row.reduce((sum, w, i) => sum + w * lin[i]!, 0),
      ),
    ),
  )
  const x = (0.4124 * sr! + 0.3576 * sg! + 0.1805 * sb!) / 0.95047
  const y = 0.2126 * sr! + 0.7152 * sg! + 0.0722 * sb!
  const z = (0.0193 * sr! + 0.1192 * sg! + 0.9505 * sb!) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

const distance = (a: Rgba, b: Rgba, matrix: readonly (readonly number[])[]): number => {
  const [l1, a1, b1] = seen(a, matrix)
  const [l2, a2, b2] = seen(b, matrix)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}

/** Under a red-green deficiency the amber solver and the red error can fall within a few units of each other. */
const SEPARATED = 30

describe('the solver and error colours under red-green deficiency', () => {
  const gap = (
    theme: Theme,
    variant: Variant,
    matrix: (typeof DICHROMACY)[keyof typeof DICHROMACY],
  ) => distance(token('solver', theme, variant), token('error', theme, variant), matrix)

  const rows = VARIANTS.filter((variant) => variant.safe).flatMap((variant) =>
    THEMES.flatMap((theme) =>
      Object.entries(DICHROMACY).map(([kind, matrix]) => ({
        variant,
        theme,
        kind,
        matrix,
        name: variant.name,
      })),
    ),
  )

  it.each(rows)(
    'the $name set keeps them apart for $kind in $theme',
    ({ variant, theme, matrix }) => {
      expect(gap(theme, variant, matrix)).toBeGreaterThanOrEqual(SEPARATED)
    },
  )

  it('shows why the option exists, since the light amber sits near the red for deuteranopia', () => {
    expect(gap('light', VARIANTS[0]!, DICHROMACY.deuteranopia)).toBeLessThan(SEPARATED)
  })
})
