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

//! ALS-XZ, where two almost locked sets share a restricted digit and a second common digit.

use super::{LogicalBoard, mask_indices, mask_to_vec};
use crate::geometry::{PEER_MASKS, SIZE, UNITS};
use crate::types::{CauseCell, Elimination, SolvingStep, Technique};

/// The most cells an almost locked set may span.
const MAX_ALS_CELLS: usize = 4;

/// N cells of one unit holding N + 1 digits between them.
struct Als {
    cells: u128,
    digits: u16,
    /// Per digit, the cells of the set holding it.
    holders: [u128; SIZE],
    /// Per digit, every cell that sees all the holders of it.
    seen_by_all: [u128; SIZE],
}

impl Als {
    fn new(board: &LogicalBoard, cells: u128, digits: u16) -> Self {
        let mut holders = [0; SIZE];
        let mut seen_by_all = [!0; SIZE];
        for i in mask_indices(cells) {
            for d in mask_indices(u128::from(board.candidates[i])) {
                holders[d] |= 1 << i;
                seen_by_all[d] &= PEER_MASKS[i];
            }
        }
        Als {
            cells,
            digits,
            holders,
            seen_by_all,
        }
    }
}

/// Collects every almost locked set grown from `open`, adding one cell of it at a time.
fn grow(board: &LogicalBoard, open: &[usize], cells: u128, digits: u16, out: &mut Vec<Als>) {
    let size = cells.count_ones() as usize;
    if size > 0 && digits.count_ones() as usize == size + 1 {
        out.push(Als::new(board, cells, digits));
    }
    if size == MAX_ALS_CELLS {
        return;
    }
    for (k, &i) in open.iter().enumerate() {
        let grown = digits | board.candidates[i];
        if grown.count_ones() as usize <= MAX_ALS_CELLS + 1 {
            grow(board, &open[k + 1..], cells | 1 << i, grown, out);
        }
    }
}

/// Every almost locked set of the board, smallest first and each once.
fn almost_locked_sets(board: &LogicalBoard) -> Vec<Als> {
    let mut sets = Vec::new();
    for unit in UNITS.iter() {
        let open: Vec<usize> = unit
            .iter()
            .copied()
            .filter(|&i| board.cells[i] == 0)
            .collect();
        grow(board, &open, 0, 0, &mut sets);
    }
    sets.sort_unstable_by_key(|s| (s.cells.count_ones(), s.cells));
    sets.dedup_by_key(|s| s.cells);
    sets
}

/// Finds disjoint almost locked sets A and B sharing a restricted digit X and a second digit Z, which leaves every cell seeing all Z holders of both.
/// The cause marks A with role 1 and B with role 2, and a cell holding X takes role 3 and lists X alone.
pub fn find_als_xz(board: &LogicalBoard) -> Option<SolvingStep> {
    let sets = almost_locked_sets(board);
    let mut with_digit = [0u128; SIZE];
    for (i, &mask) in board.candidates.iter().enumerate() {
        for d in mask_indices(u128::from(mask)) {
            with_digit[d] |= 1 << i;
        }
    }

    for (n, a) in sets.iter().enumerate() {
        for b in &sets[n + 1..] {
            let common = a.digits & b.digits;
            if a.cells & b.cells != 0 || common.count_ones() < 2 {
                continue;
            }
            if let Some(step) = pair_step(board, a, b, common, &with_digit) {
                return Some(step);
            }
        }
    }
    None
}

fn pair_step(
    board: &LogicalBoard,
    a: &Als,
    b: &Als,
    common: u16,
    with_digit: &[u128; SIZE],
) -> Option<SolvingStep> {
    for x in mask_indices(u128::from(common)) {
        if b.holders[x] & !a.seen_by_all[x] != 0 {
            continue;
        }
        for z in mask_indices(u128::from(common & !(1 << x))) {
            let reach = a.seen_by_all[z] & b.seen_by_all[z] & with_digit[z];
            if reach == 0 {
                continue;
            }
            let eliminations = mask_indices(reach)
                .map(|index| Elimination {
                    index,
                    value: z as u8 + 1,
                })
                .collect();
            return Some(SolvingStep {
                technique: Technique::AlsXz,
                placements: vec![],
                eliminations,
                cause: cause_cells(board, a, b, x),
            });
        }
    }
    None
}

fn cause_cells(board: &LogicalBoard, a: &Als, b: &Als, x: usize) -> Vec<CauseCell> {
    let carriers = a.holders[x] | b.holders[x];
    [(a.cells, 1), (b.cells, 2)]
        .into_iter()
        .flat_map(|(cells, role)| {
            mask_indices(cells)
                .map(move |index| (index, if carriers >> index & 1 == 1 { 3 } else { role }))
        })
        .map(|(index, role)| CauseCell {
            index,
            role,
            candidates: if role == 3 {
                vec![x as u8 + 1]
            } else {
                mask_to_vec(board.candidates[index])
            },
        })
        .collect()
}
