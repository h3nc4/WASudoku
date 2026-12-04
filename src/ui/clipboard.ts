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

import type { ToastSink } from '../runtime/deps'
import type { Store } from '../runtime/store'

/** The part of the clipboard the paste button reads. */
export interface ClipboardSource {
  readText(): Promise<string>
}

/** Reads the clipboard on a press and sends its text as a paste, where the browser allows the read. */
export const pasteFromClipboard =
  (clipboard: ClipboardSource | undefined, store: Pick<Store, 'dispatch'>, toast: ToastSink) =>
  (): void => {
    if (clipboard === undefined) {
      toast('clipboardUnavailable', 'error')
      return
    }
    clipboard.readText().then(
      (text) => {
        store.dispatch({ type: 'paste', text })
      },
      () => {
        toast('pasteFailed', 'error')
      },
    )
  }
