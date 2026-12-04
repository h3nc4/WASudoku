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

import { pageStorage } from '../runtime/storage'

/** The storage key of the React app, kept so a choice stored then still applies. */
export const THEME_KEY = 'wasudoku-ui-theme'

export type Theme = 'light' | 'dark'

/** The app opens dark whatever the system says, as the React app did. */
export const DEFAULT_THEME: Theme = 'dark'

/** The display options a player can turn on, each stored as its own key and set as a root data attribute. */
export const DISPLAY_OPTIONS = {
  contrast: { key: 'wasudoku-ui-contrast', attribute: 'contrast', on: 'high' },
  highlight: { key: 'wasudoku-ui-highlight', attribute: 'highlight', on: 'safe' },
} as const

export type DisplayOption = keyof typeof DISPLAY_OPTIONS

const { contrast: CONTRAST, highlight: HIGHLIGHT } = DISPLAY_OPTIONS

// Sets the stored theme and display options before first paint, with the OS as the fallback for `system` and contrast.
// A page that already sets data-theme keeps it, and a frame reads sessionStorage as pageStorage does.
export const THEME_SCRIPT = `(()=>{const r=document.documentElement;let t=null,c=null,h=null,d=true,m=false;try{const s=self===top?localStorage:sessionStorage;t=s.getItem(${JSON.stringify(THEME_KEY)});c=s.getItem(${JSON.stringify(CONTRAST.key)});h=s.getItem(${JSON.stringify(HIGHLIGHT.key)});d=matchMedia('(prefers-color-scheme: dark)').matches;m=matchMedia('(prefers-contrast: more)').matches}catch{}if(!r.dataset.theme)r.dataset.theme=t==='light'||(t==='system'&&!d)?'light':${JSON.stringify(DEFAULT_THEME)};if(c==='${CONTRAST.on}'||(c!=='normal'&&m))r.dataset.${CONTRAST.attribute}='${CONTRAST.on}';if(h==='${HIGHLIGHT.on}')r.dataset.${HIGHLIGHT.attribute}='${HIGHLIGHT.on}'})()`

/** The CSP source of THEME_SCRIPT, for a `script-src` that doesn't allow inline scripts. */
export const THEME_SCRIPT_HASH = "'sha256-kuRbaElENJLwxQvdAHCTsiV1zRqLN3fzqgZ815HQtAs='"

export const readTheme = (doc: Document): Theme =>
  doc.documentElement.dataset['theme'] === 'light' ? 'light' : DEFAULT_THEME

/** Stores a setting, which then applies to this visit only where a private window refuses storage. */
export const saveSetting = (doc: Document, key: string, value: string): void => {
  const view = doc.defaultView
  try {
    if (view) pageStorage(view).setItem(key, value)
  } catch {
    // The choice is not kept, and the page already shows it.
  }
}

/** Runs a root change with transitions held off, so no colour fades between the two looks. */
export function withoutTransitions(doc: Document, change: () => void): void {
  const root = doc.documentElement
  root.classList.add('theme-switching')
  change()
  // Forcing layout settles every colour while transitions are held off, so none start afterwards.
  root.getBoundingClientRect()
  root.classList.remove('theme-switching')
}

export function applyTheme(doc: Document, theme: Theme): void {
  withoutTransitions(doc, () => {
    doc.documentElement.dataset['theme'] = theme
  })
}

export const isOptionOn = (doc: Document, option: DisplayOption): boolean => {
  const { attribute, on } = DISPLAY_OPTIONS[option]
  return doc.documentElement.dataset[attribute] === on
}

export function applyOption(doc: Document, option: DisplayOption, on: boolean): void {
  const { attribute, on: value } = DISPLAY_OPTIONS[option]
  withoutTransitions(doc, () => {
    if (on) doc.documentElement.dataset[attribute] = value
    else Reflect.deleteProperty(doc.documentElement.dataset, attribute)
  })
}

/** Flips a display option and stores it, writing the off state out so it beats prefers-contrast. */
export function toggleOption(doc: Document, option: DisplayOption): boolean {
  const next = !isOptionOn(doc, option)
  const { key, on } = DISPLAY_OPTIONS[option]
  saveSetting(doc, key, next ? on : 'normal')
  applyOption(doc, option, next)
  return next
}

export interface ThemeOptions {
  readonly reducedMotion?: () => boolean
}

const prefersReducedMotion = (doc: Document) => (): boolean =>
  doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches ?? true

/** Flips the theme inside a view transition where the engine has one, and stores the choice. */
export function toggleTheme(doc: Document, options: ThemeOptions = {}): Theme {
  const next: Theme = readTheme(doc) === 'dark' ? 'light' : 'dark'
  const reduce = options.reducedMotion ?? prefersReducedMotion(doc)
  saveSetting(doc, THEME_KEY, next)
  if (reduce() || !('startViewTransition' in doc)) applyTheme(doc, next)
  else
    doc.startViewTransition(() => {
      applyTheme(doc, next)
    })
  return next
}

/** Wires the toggle button, and follows a theme chosen in another tab. */
export function bindThemeToggle(button: HTMLElement, options: ThemeOptions = {}): () => void {
  const doc = button.ownerDocument
  const controller = new AbortController()
  const { signal } = controller
  button.addEventListener('click', () => toggleTheme(doc, options), { signal })
  doc.defaultView?.addEventListener(
    'storage',
    (event) => {
      if (event.key === THEME_KEY && (event.newValue === 'light' || event.newValue === 'dark')) {
        applyTheme(doc, event.newValue)
      }
    },
    { signal },
  )
  return () => {
    controller.abort()
  }
}
