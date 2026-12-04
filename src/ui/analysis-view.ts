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
import { iconHref } from '../components/icons'
import { type Analysis, selectCustomAnalysis, selectWinAnalysis } from '../core/game/selectors'
import {
  ANALYSIS,
  type AnalysisText,
  countLine,
  hardestLine,
  SCORE_HREF,
  scoreLine,
} from '../core/text/analysis'
import { watch } from '../runtime/signals'
import type { Store } from '../runtime/store'
import { bindDialog } from './dialog'
import { Disposer, required, setHidden, setText } from './dom'

const BLOCK_CLASS = 'flex flex-col gap-2 text-sm'

const blockMarkup = (text: AnalysisText): string =>
  `<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1"><dt class="text-muted-foreground">${text.score}</dt><dd class="voice-mono font-semibold tabular-nums" data-score></dd><dt class="text-muted-foreground">${text.hardest}</dt><dd data-hardest></dd></dl><p class="text-muted-foreground" data-beyond hidden>${text.beyondLogic}</p><p class="text-muted-foreground text-xs">${text.techniques}</p><ul class="flex flex-wrap gap-x-4 gap-y-1" data-counts></ul><a class="text-solver text-xs underline" href="${SCORE_HREF}" target="_blank">${text.about}</a>`

const dialogMarkup = (text: AnalysisText): string =>
  `<form method="dialog" class="contents"><h2 id="analysis-dialog-title" class="voice-ink text-ink text-xl leading-tight tracking-tight">${text.title}</h2><section id="custom-analysis" hidden></section><button type="submit" value="start" class="btn sm:self-end" data-variant="primary" data-size="md" autofocus>${text.start}</button><button type="submit" value="close" class="ring-offset-card focus-visible:ring-ring text-muted-foreground hover:text-foreground absolute top-4 right-4 rounded-[4px] transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-offset-2"><svg class="icon size-4" aria-hidden="true"><use href="${iconHref('x')}"></use></svg><span class="sr-only">Close</span></button></form>`

export function fillBlock(block: HTMLElement, text: AnalysisText = ANALYSIS): void {
  block.className = BLOCK_CLASS
  block.innerHTML = blockMarkup(text)
}

/** Builds the dialog a typed-in puzzle opens, which the page leaves out until it is needed. */
function createDialog(doc: Document, text: AnalysisText): HTMLDialogElement {
  const dialog = doc.createElement('dialog')
  dialog.id = 'analysis-dialog'
  dialog.className = 'dlg sm:max-w-md'
  dialog.setAttribute('closedby', 'any')
  dialog.setAttribute('aria-labelledby', 'analysis-dialog-title')
  dialog.setAttribute('aria-describedby', 'custom-analysis')
  dialog.innerHTML = dialogMarkup(text)
  doc.body.append(dialog)
  return dialog
}

/** Fills an analysis block, or hides it while there is nothing to show. */
export function renderAnalysis(
  doc: Document,
  block: HTMLElement,
  analysis: Analysis | null,
  text: AnalysisText = ANALYSIS,
): void {
  setHidden(block, analysis === null)
  if (analysis === null) return
  setText(required(block, '[data-score]', HTMLElement), scoreLine(text, analysis))
  setText(required(block, '[data-hardest]', HTMLElement), hardestLine(text, analysis))
  setHidden(required(block, '[data-beyond]', HTMLElement), !analysis.beyondLogic)
  const items = analysis.counts.map(({ technique, count }) => {
    const item = doc.createElement('li')
    item.textContent = countLine(text, technique, count)
    return item
  })
  required(block, '[data-counts]', HTMLElement).replaceChildren(...items)
}

/** Gives the win dialog's empty block the markup of the dialog's own, under a heading. */
function copyBlock(doc: Document, from: HTMLElement, into: HTMLElement): void {
  const heading = doc.createElement('h3')
  heading.className = 'voice-mono text-muted-foreground text-xs tracking-wider uppercase'
  heading.textContent = ANALYSIS.title
  into.className = from.className
  into.replaceChildren(heading, ...[...from.children].map((child) => child.cloneNode(true)))
}

/** Binds the win dialog's analysis and builds the dialog that follows a validation. */
export function mountAnalysis(doc: Document, store: Store, onOpen: () => void): () => void {
  const disposer = new Disposer()
  const win = required(doc, '#win-analysis', HTMLElement)
  const element = createDialog(doc, ANALYSIS)
  const custom = required(element, '#custom-analysis', HTMLElement)
  disposer.add(() => {
    element.remove()
  })
  fillBlock(custom)
  copyBlock(doc, custom, win)
  const dialog = bindDialog(element, {
    onOpen,
    onClose: () => {
      store.dispatch({ type: 'dismissAnalysis' })
    },
  })
  disposer.add(dialog.dispose)

  const won = store.select(selectWinAnalysis)
  disposer.add(
    watch(() => {
      renderAnalysis(doc, win, won())
    }),
  )

  const typed = store.select(selectCustomAnalysis)
  disposer.add(
    watch(() => {
      const analysis = typed()
      renderAnalysis(doc, custom, analysis)
      if (analysis === null) dialog.close()
      else dialog.open()
    }),
  )
  return disposer.dispose
}
