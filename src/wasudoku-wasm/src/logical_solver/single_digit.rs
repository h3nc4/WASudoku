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

use super::{LogicalBoard, common_peer_eliminations, mask_to_vec};
use crate::geometry::{SIZE, box_of, cell};
use crate::types::{CauseCell, Elimination, SolvingStep, Technique};

// --- Skyscraper ---

pub fn find_skyscraper(board: &LogicalBoard) -> Option<SolvingStep> {
    let (row_masks, col_masks) = board.get_all_fish_masks();

    for num in 1..=SIZE {
        // Check Rows base
        if let Some(step) = check_skyscraper(board, num, &row_masks[num], true) {
            return Some(step);
        }
        // Check Cols base
        if let Some(step) = check_skyscraper(board, num, &col_masks[num], false) {
            return Some(step);
        }
    }
    None
}

#[inline]
fn check_skyscraper(
    board: &LogicalBoard,
    num: usize,
    masks: &[u16; SIZE],
    is_row_base: bool,
) -> Option<SolvingStep> {
    // Find indices of rows/cols with exactly 2 candidates
    let valid_indices: Vec<usize> = masks
        .iter()
        .enumerate()
        .filter(|&(_, m)| m.count_ones() == 2)
        .map(|(i, _)| i)
        .collect();

    if valid_indices.len() < 2 {
        return None;
    }

    for i in 0..valid_indices.len() {
        for j in (i + 1)..valid_indices.len() {
            if let Some(step) = check_skyscraper_pair(
                board,
                num,
                masks,
                is_row_base,
                valid_indices[i],
                valid_indices[j],
            ) {
                return Some(step);
            }
        }
    }
    None
}

fn check_skyscraper_pair(
    board: &LogicalBoard,
    num: usize,
    masks: &[u16; SIZE],
    is_row_base: bool,
    r1: usize,
    r2: usize,
) -> Option<SolvingStep> {
    let m1 = masks[r1];
    let m2 = masks[r2];

    // Check alignment: Do they share exactly ONE common column bit?
    let common = m1 & m2;
    if common.count_ones() != 1 {
        return None;
    }

    // Get coordinates of the roof cells
    let c1_idx = (m1 & !common).trailing_zeros() as usize;
    let c2_idx = (m2 & !common).trailing_zeros() as usize;

    let roof_cell_1 = if is_row_base {
        cell(r1, c1_idx)
    } else {
        cell(c1_idx, r1)
    };
    let roof_cell_2 = if is_row_base {
        cell(r2, c2_idx)
    } else {
        cell(c2_idx, r2)
    };

    // Also store the base cells for highlighting
    let base_col = common.trailing_zeros() as usize;
    let base_cell_1 = if is_row_base {
        cell(r1, base_col)
    } else {
        cell(base_col, r1)
    };
    let base_cell_2 = if is_row_base {
        cell(r2, base_col)
    } else {
        cell(base_col, r2)
    };

    // Eliminate num from intersection of roof cells
    let elims = common_peer_eliminations(board, &[roof_cell_1, roof_cell_2], num as u8);

    if !elims.is_empty() {
        return Some(SolvingStep {
            technique: Technique::Skyscraper,
            placements: vec![],
            eliminations: elims,
            cause: vec![
                CauseCell {
                    index: roof_cell_1,
                    role: 0,
                    candidates: vec![num as u8],
                },
                CauseCell {
                    index: roof_cell_2,
                    role: 0,
                    candidates: vec![num as u8],
                },
                CauseCell {
                    index: base_cell_1,
                    role: 0,
                    candidates: vec![num as u8],
                },
                CauseCell {
                    index: base_cell_2,
                    role: 0,
                    candidates: vec![num as u8],
                },
            ],
        });
    }
    None
}

// --- Two-String Kite ---

pub fn find_two_string_kite(board: &LogicalBoard) -> Option<SolvingStep> {
    let (row_masks, col_masks) = board.get_all_fish_masks();

    for num in 1..=SIZE {
        if let Some(step) = check_two_string_kite_for_num(board, num, &row_masks, &col_masks) {
            return Some(step);
        }
    }
    None
}

fn check_two_string_kite_for_num(
    board: &LogicalBoard,
    num: usize,
    row_masks: &[[u16; SIZE]; SIZE + 1],
    col_masks: &[[u16; SIZE]; SIZE + 1],
) -> Option<SolvingStep> {
    let rows_2: Vec<usize> = row_masks[num]
        .iter()
        .enumerate()
        .filter(|&(_, m)| m.count_ones() == 2)
        .map(|(i, _)| i)
        .collect();
    let cols_2: Vec<usize> = col_masks[num]
        .iter()
        .enumerate()
        .filter(|&(_, m)| m.count_ones() == 2)
        .map(|(i, _)| i)
        .collect();

    for &r in &rows_2 {
        for &c in &cols_2 {
            if let Some(step) =
                check_kite_intersection(board, num, r, c, row_masks[num][r], col_masks[num][c])
            {
                return Some(step);
            }
        }
    }
    None
}

fn check_kite_intersection(
    board: &LogicalBoard,
    num: usize,
    r: usize,
    c: usize,
    r_mask: u16,
    c_mask: u16,
) -> Option<SolvingStep> {
    let r_cols = mask_to_vec(r_mask);
    let c_rows = mask_to_vec(c_mask);

    let cell_r1 = cell(r, r_cols[0] as usize - 1);
    let cell_r2 = cell(r, r_cols[1] as usize - 1);

    let cell_c1 = cell(c_rows[0] as usize - 1, c);
    let cell_c2 = cell(c_rows[1] as usize - 1, c);

    find_kite_connection(board, num, [cell_r1, cell_r2], [cell_c1, cell_c2])
}

fn find_kite_connection(
    board: &LogicalBoard,
    num: usize,
    row_cells: [usize; 2],
    col_cells: [usize; 2],
) -> Option<SolvingStep> {
    for &rc in &row_cells {
        for &cc in &col_cells {
            if let Some(step) = check_kite_pair(board, num, rc, cc, row_cells, col_cells) {
                return Some(step);
            }
        }
    }
    None
}

fn check_kite_pair(
    board: &LogicalBoard,
    num: usize,
    rc: usize,
    cc: usize,
    row_cells: [usize; 2],
    col_cells: [usize; 2],
) -> Option<SolvingStep> {
    if rc == cc {
        return None;
    }

    if box_of(rc) == box_of(cc) {
        let other_rc = if rc == row_cells[0] {
            row_cells[1]
        } else {
            row_cells[0]
        };
        let other_cc = if cc == col_cells[0] {
            col_cells[1]
        } else {
            col_cells[0]
        };
        return construct_kite_step(board, num, rc, cc, other_rc, other_cc);
    }
    None
}

fn construct_kite_step(
    board: &LogicalBoard,
    num: usize,
    rc: usize,
    cc: usize,
    other_rc: usize,
    other_cc: usize,
) -> Option<SolvingStep> {
    // Eliminate from intersection of other_rc and other_cc
    let elims = common_peer_eliminations(board, &[other_rc, other_cc], num as u8);

    if !elims.is_empty() {
        return Some(SolvingStep {
            technique: Technique::TwoStringKite,
            placements: vec![],
            eliminations: elims,
            cause: vec![
                CauseCell {
                    index: rc,
                    role: 0,
                    candidates: vec![num as u8],
                },
                CauseCell {
                    index: cc,
                    role: 0,
                    candidates: vec![num as u8],
                },
                CauseCell {
                    index: other_rc,
                    role: 0,
                    candidates: vec![num as u8],
                },
                CauseCell {
                    index: other_cc,
                    role: 0,
                    candidates: vec![num as u8],
                },
            ],
        });
    }
    None
}

// --- Empty Rectangle ---

/// The cell at `(a, b)` in the orientation being read, which is flipped for the row variant.
fn oriented(transposed: bool, a: usize, b: usize) -> usize {
    if transposed { cell(b, a) } else { cell(a, b) }
}

pub fn find_empty_rectangle(board: &LogicalBoard) -> Option<SolvingStep> {
    let (row_masks, col_masks) = board.get_all_fish_masks();

    for num in 1..=SIZE {
        // The row variant is the column one with every row and column swapped
        for (transposed, links) in [(false, &col_masks[num]), (true, &row_masks[num])] {
            for box_index in 0..SIZE {
                if let Some(step) = check_empty_rectangle_box(
                    board,
                    num,
                    transposed,
                    links,
                    (box_index / 3, box_index % 3),
                ) {
                    return Some(step);
                }
            }
        }
    }
    None
}

fn check_empty_rectangle_box(
    board: &LogicalBoard,
    num: usize,
    transposed: bool,
    links: &[u16; SIZE],
    (box_a, box_b): (usize, usize),
) -> Option<SolvingStep> {
    let bit = 1u16 << (num - 1);
    let members: Vec<(usize, usize)> = (0..SIZE)
        .map(|i| (box_a * 3 + i / 3, box_b * 3 + i % 3))
        .filter(|&(a, b)| board.candidates[oriented(transposed, a, b)] & bit != 0)
        .collect();

    // On a single line the digit is Pointing, so a rectangle spans two lines both ways
    let (lines, offsets) = members.iter().fold((0u16, 0u16), |(l, o), &(a, b)| {
        (l | 1 << (a % 3), o | 1 << (b % 3))
    });
    if lines.count_ones() < 2 || offsets.count_ones() < 2 {
        return None;
    }

    (0..SIZE).find_map(|cross| {
        let (r, c) = (box_a * 3 + cross / 3, box_b * 3 + cross % 3);
        if !members.iter().all(|&(a, b)| a == r || b == c) {
            return None;
        }
        let ctx = (num, transposed, (r, c));
        (0..SIZE)
            .filter(|&k| k / 3 != c / 3 && links[k].count_ones() == 2)
            .find_map(|k| empty_rectangle_link(board, ctx, k, links[k], &members))
    })
}

/// Reads the pair on line `k` against the cross at `(r, c)`, striking the digit where `(far, c)` sees it.
fn empty_rectangle_link(
    board: &LogicalBoard,
    (num, transposed, (r, c)): (usize, bool, (usize, usize)),
    k: usize,
    mask: u16,
    members: &[(usize, usize)],
) -> Option<SolvingStep> {
    let first = mask.trailing_zeros() as usize;
    let second = (mask & (mask - 1)).trailing_zeros() as usize;
    let (near, far) = if first == r {
        (first, second)
    } else {
        (second, first)
    };
    let target = oriented(transposed, far, c);
    if near != r || far / 3 == r / 3 || board.candidates[target] & (1 << (num - 1)) == 0 {
        return None;
    }

    let digit = vec![num as u8];
    let mut cause: Vec<CauseCell> = members
        .iter()
        .map(|&(a, b)| CauseCell {
            index: oriented(transposed, a, b),
            role: 0,
            candidates: digit.clone(),
        })
        .collect();
    cause.extend([near, far].map(|a| CauseCell {
        index: oriented(transposed, a, k),
        role: 0,
        candidates: digit.clone(),
    }));
    Some(SolvingStep {
        technique: Technique::EmptyRectangle,
        placements: vec![],
        eliminations: vec![Elimination {
            index: target,
            value: num as u8,
        }],
        cause,
    })
}
