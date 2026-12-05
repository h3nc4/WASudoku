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
use crate::geometry::{COLS, ROWS, SIZE, UNITS, box_of, cell, col_of, row_of};
use crate::types::{CauseCell, Elimination, SolvingStep, Technique};

/// Corner positions of a rectangle in reading order, as `[top left, top right, bottom left, bottom right]`.
type Corners = [usize; 4];

/// A rectangle's two floor corners, which hold the same pair, and its two roof corners.
const SIDES: [([usize; 2], [usize; 2]); 4] = [
    ([0, 1], [2, 3]),
    ([2, 3], [0, 1]),
    ([0, 2], [1, 3]),
    ([1, 3], [0, 2]),
];

/// A rectangle whose floor cells hold only `x` and `y`, with `x` the lower digit.
struct Split {
    floor: [usize; 2],
    roof: [usize; 2],
    x: u8,
    y: u8,
}

impl Split {
    /// The floor cells holding `x` and `y`, then the roof cells holding `roof_digits`.
    fn cause(&self, roof_digits: &[u8]) -> Vec<CauseCell> {
        let floor = self.floor.map(|index| CauseCell {
            index,
            role: 0,
            candidates: vec![self.x, self.y],
        });
        let roof = self.roof.map(|index| CauseCell {
            index,
            role: 0,
            candidates: roof_digits.to_vec(),
        });
        floor.into_iter().chain(roof).collect()
    }
}

/// Every empty rectangle spread over exactly two boxes, in row pair then column pair order.
fn rectangles(board: &LogicalBoard) -> impl Iterator<Item = Corners> + '_ {
    (0..SIZE).flat_map(move |r1| {
        ((r1 + 1)..SIZE).flat_map(move |r2| {
            (0..SIZE).flat_map(move |c1| {
                ((c1 + 1)..SIZE)
                    .map(move |c2| [cell(r1, c1), cell(r1, c2), cell(r2, c1), cell(r2, c2)])
                    .filter(move |corners| {
                        is_valid_ur_geometry(corners)
                            && corners.iter().all(|&i| board.cells[i] == 0)
                    })
            })
        })
    })
}

/// Every way to read a rectangle as two floor cells holding one pair and two roof cells holding more.
fn splits(board: &LogicalBoard, corners: Corners) -> impl Iterator<Item = Split> + '_ {
    SIDES.into_iter().filter_map(move |(floor, roof)| {
        let mask = board.candidates[corners[floor[0]]];
        let roof_masks = roof.map(|i| board.candidates[corners[i]]);
        let holds_pair = roof_masks.iter().all(|&m| m & mask == mask);
        let is_deadly = roof_masks == [mask; 2];
        if mask.count_ones() != 2
            || board.candidates[corners[floor[1]]] != mask
            || !holds_pair
            || is_deadly
        {
            return None;
        }
        Some(Split {
            floor: floor.map(|i| corners[i]),
            roof: roof.map(|i| corners[i]),
            x: mask.trailing_zeros() as u8 + 1,
            y: 16 - mask.leading_zeros() as u8,
        })
    })
}

/// Searches for Unique Rectangle Type 1.
pub fn find_unique_rectangle_type_1(board: &LogicalBoard) -> Option<SolvingStep> {
    rectangles(board).find_map(|corners| solve_ur_type_1(board, &corners))
}

/// Searches for Unique Rectangle Type 2, where both roof cells hold the same extra digit.
pub fn find_unique_rectangle_type_2(board: &LogicalBoard) -> Option<SolvingStep> {
    rectangles(board)
        .find_map(|corners| splits(board, corners).find_map(|split| solve_ur_type_2(board, &split)))
}

/// Searches for Unique Rectangle Type 4, where one floor digit is confined to the roof within a unit.
pub fn find_unique_rectangle_type_4(board: &LogicalBoard) -> Option<SolvingStep> {
    rectangles(board)
        .find_map(|corners| splits(board, corners).find_map(|split| solve_ur_type_4(board, &split)))
}

/// Searches for a Hidden Unique Rectangle, where strong links on one digit rule out the other in the far corner.
pub fn find_hidden_unique_rectangle(board: &LogicalBoard) -> Option<SolvingStep> {
    rectangles(board)
        .find_map(|corners| (0..4).find_map(|corner| solve_hidden_ur(board, &corners, corner)))
}

#[inline]
fn is_valid_ur_geometry(indices: &[usize; 4]) -> bool {
    let b_tl = box_of(indices[0]);
    let b_tr = box_of(indices[1]);
    let b_bl = box_of(indices[2]);
    let b_br = box_of(indices[3]);

    // Case 1: Vertical sharing (Floor/Ceiling in different boxes)
    if b_tl == b_bl && b_tr == b_br && b_tl != b_tr {
        return true;
    }
    // Case 2: Horizontal sharing (Walls in different boxes)
    if b_tl == b_tr && b_bl == b_br && b_tl != b_bl {
        return true;
    }

    false
}

fn solve_ur_type_1(board: &LogicalBoard, indices: &[usize; 4]) -> Option<SolvingStep> {
    let masks: Vec<u16> = indices.iter().map(|&i| board.candidates[i]).collect();

    // Check if we have at least 3 bivalue cells with the same mask
    let mut common_mask = 0;
    let mut bivalue_count = 0;

    for i in 0..4 {
        if masks[i].count_ones() == 2 {
            let count = masks.iter().filter(|&&m| m == masks[i]).count();
            if count >= 3 {
                bivalue_count = count;
                common_mask = masks[i];
                break;
            }
        }
    }

    if bivalue_count < 3 {
        return None;
    }

    // Find the "target" cell
    for i in 0..4 {
        let mask = masks[i];
        if mask != common_mask && (mask & common_mask) == common_mask {
            let elim_vals = mask_to_vec(common_mask);
            let eliminations: Vec<Elimination> = elim_vals
                .iter()
                .map(|&val| Elimination {
                    index: indices[i],
                    value: val,
                })
                .collect();

            let cause: Vec<CauseCell> = indices
                .iter()
                .enumerate()
                .filter(|&(idx, _)| idx != i)
                .map(|(_, &cell_idx)| CauseCell {
                    index: cell_idx,
                    role: 0,
                    candidates: elim_vals.clone(),
                })
                .collect();

            return Some(SolvingStep {
                technique: Technique::UniqueRectangleType1,
                placements: vec![],
                eliminations,
                cause,
            });
        }
    }

    None
}

fn solve_ur_type_2(board: &LogicalBoard, split: &Split) -> Option<SolvingStep> {
    let [a, b] = split.roof.map(|i| board.candidates[i]);
    let pair = (1 << (split.x - 1)) | (1 << (split.y - 1));
    if a != b || a.count_ones() != 3 {
        return None;
    }
    let extra = (a & !pair).trailing_zeros() as u8 + 1;
    let eliminations = common_peer_eliminations(board, &split.roof, extra);
    if eliminations.is_empty() {
        return None;
    }
    Some(SolvingStep {
        technique: Technique::UniqueRectangleType2,
        placements: vec![],
        eliminations,
        cause: split.cause(&[split.x, split.y, extra]),
    })
}

fn solve_ur_type_4(board: &LogicalBoard, split: &Split) -> Option<SolvingStep> {
    for (kept, struck) in [(split.x, split.y), (split.y, split.x)] {
        let bit = 1 << (kept - 1);
        let confined = UNITS.iter().any(|unit| {
            split.roof.iter().all(|i| unit.contains(i))
                && unit
                    .iter()
                    .filter(|&&i| board.candidates[i] & bit != 0)
                    .count()
                    == 2
        });
        if confined {
            return Some(SolvingStep {
                technique: Technique::UniqueRectangleType4,
                placements: vec![],
                eliminations: split
                    .roof
                    .map(|index| Elimination {
                        index,
                        value: struck,
                    })
                    .to_vec(),
                cause: split.cause(&[split.x, split.y]),
            });
        }
    }
    None
}

fn solve_hidden_ur(board: &LogicalBoard, corners: &Corners, corner: usize) -> Option<SolvingStep> {
    let [a, d] = [corners[corner], corners[3 - corner]];
    let mask = board.candidates[a];
    if mask.count_ones() != 2 {
        return None;
    }
    let row_end = cell(row_of(d), col_of(a));
    let col_end = cell(row_of(a), col_of(d));
    if [row_end, col_end, d]
        .iter()
        .any(|&i| board.candidates[i] & mask != mask)
    {
        return None;
    }
    let digits = mask_to_vec(mask);
    for (x, y) in [(digits[0], digits[1]), (digits[1], digits[0])] {
        let bit = 1 << (x - 1);
        let linked = |unit: &[usize; SIZE]| {
            unit.iter()
                .filter(|&&i| board.candidates[i] & bit != 0)
                .count()
                == 2
        };
        if linked(&ROWS[row_of(d)]) && linked(&COLS[col_of(d)]) {
            let cause = [(a, vec![x, y]), (row_end, vec![x]), (col_end, vec![x])]
                .into_iter()
                .map(|(index, candidates)| CauseCell {
                    index,
                    role: 0,
                    candidates,
                })
                .collect();
            return Some(SolvingStep {
                technique: Technique::HiddenUniqueRectangle,
                placements: vec![],
                eliminations: vec![Elimination { index: d, value: y }],
                cause,
            });
        }
    }
    None
}
