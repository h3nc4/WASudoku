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

import { RATED, WEIGHTS } from '../core/game/score'
import { techniqueName } from '../core/text/techniques'
import {
  articleLd,
  type PageLink,
  type PageMeta,
  SITE_NAME,
  SOLVER_PATH,
  techniquePath,
} from './site'
import { FINDERS, type Level, levelOf, techniqueSlug } from './techniques'

/** One technique in solver order. Techniques one finder reports share its position. */
export interface FinderRow extends PageLink {
  readonly position: number
  readonly level: Level | null
}

const BUDGET_BITS = 21
/** The guesses one search may make, as SEARCH_BUDGET in api.rs sets it. */
export const SEARCH_BUDGET = 1 << BUDGET_BITS

export interface Section {
  readonly id: string
  readonly heading: string
  readonly paragraphs: readonly string[]
}

const head = {
  title: `How the solver works - ${SITE_NAME}`,
  description:
    'WASudoku solves a puzzle with human techniques first, in a fixed order, and finishes with a backtracking search only when logic runs out.',
  path: SOLVER_PATH,
}

export const SOLVER_META: PageMeta = {
  ...head,
  type: 'article',
  jsonLd: articleLd('TechArticle', head, 'Sudoku solving'),
}

export const SOLVER_INTRO =
  'WASudoku solves a puzzle the way a person would, one deduction at a time, and every step can be replayed and explained. The solver is written in Rust and compiled to WebAssembly. It runs in a worker thread inside the browser, which keeps every puzzle on the device.'

export const LOGIC: Section = {
  id: 'logic',
  heading: 'Logic first',
  paragraphs: [
    'The solver starts from the puzzle and notes the candidates of each empty cell. A candidate is a digit missing from the row, the column and the box of that cell.',
    'It then runs a list of finders in a fixed order, and takes the step from the first one that finds anything. That step places digits or removes candidates. The solver then starts again from the top of the list, which tries the cheap techniques before the expensive ones.',
    'When no finder has anything to offer, the logical part stops. On most puzzles that happens because the board is full.',
  ],
}

export const ORDER: Section = {
  id: 'techniques',
  heading: 'Technique order',
  paragraphs: [
    'The table lists the finders in the order the solver runs them. The puzzle generator grades each step by its level. Easy puzzles use only Basic steps, Medium puzzles go up to Intermediate and Hard puzzles up to Advanced, while Expert puzzles need at least two Master steps.',
    'The fish finder tries an X-Wing on each digit from 1 to 9, then a Swordfish on each digit, then a Jellyfish, on rows before columns. The finned fish finder runs after the Empty Rectangle, still at the Advanced level, and tries Finned and Sashimi X-Wings on each digit before Finned and Sashimi Swordfish.',
    'The colouring finder links, for each digit, the pairs of cells that are its only two places in a row, column or box. It paints each connected chain of four cells or more in two colours and then looks for a colour that contradicts itself or a cell that sees both.',
    'The X-Chain finder runs at the Master level, after the W-Wing. For each digit it reuses the colouring links and looks for a chain of six or eight cells, shortest first, that alternates those links with a weak link between two cells that see each other.',
    'The Naked Quad runs after the fish finder and before the wings, at the Advanced level. The Hidden Quad runs at the Master level, after the chains and before the ALS-XZ.',
    'Skyscraper, Two-String Kite and Empty Rectangle each work on one digit at a time, from 1 to 9, and the first digit with a pattern gives the step.',
  ],
}

export const SEARCH: Section = {
  id: 'backtracking',
  heading: 'Then backtracking',
  paragraphs: [
    'Some puzzles stop with empty cells, because no technique on the list applies. Extreme puzzles are generated this way on purpose. The rest of the board then comes from a depth-first search.',
    'The search takes the empty cell with the fewest candidates and places each of its digits there, in ascending order. After each guess it fills in every cell left with one candidate. A cell with no candidates means the guess was wrong, and the search goes back to try the next digit.',
    `Before the logical steps run, a second search counts the solutions, stopping at two. A puzzle with no solution is refused, and when there is exactly one, that solution is the one the walkthrough ends on. Each search gives up after ${SEARCH_BUDGET.toLocaleString('en-US')} guesses, so no board can keep the worker busy for long.`,
    'The walkthrough marks the point where logic stopped with one Backtracking step, which fills every remaining cell at once.',
  ],
}

export const SCORE: Section = {
  id: 'score',
  heading: 'Difficulty score',
  paragraphs: [
    'The score adds up what every logical step cost. Each technique has a weight, listed below, and a step costs the weight of its technique. A puzzle solved by 30 Naked Singles and 5 Hidden Singles scores 375.',
    "The weights keep the order of the ratings in Sudoku Explainer, which most solvers publish, taken times ten. The two singles are the exception and keep the solver's own order, since it tries a Naked Single first. A weight ranks techniques against each other and does not measure the effort of a person.",
    'A longer solve scores higher than a shorter one made of the same techniques, because every step is work for the player. The hardest step is shown beside the score for that reason, since one X-Wing and a long run of pairs can reach the same total.',
    'A puzzle that needs the search is beyond logic. Its score covers only the logical steps before the search and is shown as a lower bound, because the search has no technique to weigh. Every Extreme puzzle is generated this way, so for Extreme the flag says more than the number does.',
    'Across 500 generated puzzles of each level, Easy scored 490 to 600, Medium 680 to 950, Hard 800 to 1220 and Expert 910 to 1430. Neighbouring levels overlap, most of all Hard and Expert, so the level and the score are two readings of one puzzle.',
  ],
}

/** The weight table, from the lightest technique to the heaviest. */
export const scoreRows = (): (PageLink & { readonly weight: number })[] =>
  RATED.map((technique) => ({
    href: techniquePath(techniqueSlug(technique)),
    label: techniqueName(technique),
    weight: WEIGHTS[technique],
  }))

/** The finder table, each technique linked to its own page. */
export const finderRows = (): FinderRow[] =>
  FINDERS.flatMap(({ techniques }, index) =>
    techniques.map((technique) => ({
      position: index + 1,
      level: levelOf(technique),
      href: techniquePath(techniqueSlug(technique)),
      label: techniqueName(technique),
    })),
  )

export const ALL_TECHNIQUES: PageLink = {
  href: `${SOLVER_PATH}#${ORDER.id}`,
  label: 'All techniques',
}

export const BACKTRACKING_LINK: PageLink = {
  href: techniquePath(techniqueSlug('Backtracking')),
  label: 'Backtracking',
}
