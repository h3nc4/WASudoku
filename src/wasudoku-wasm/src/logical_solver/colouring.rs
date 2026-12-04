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

//! Simple Colouring on the conjugate links of each digit.

use super::{LogicalBoard, mask_indices};
use crate::geometry::{
    ALL_CELLS, CELLS, MAX_DIGIT, PEER_MASKS, SIZE, UNIT_COUNT, box_of, col_of, row_of,
};
use crate::types::{CauseCell, Elimination, SolvingStep, Technique};

/// The fewest cells a cluster needs, which leaves the smaller ones to Skyscraper and Two-String Kite.
const MIN_CLUSTER: u32 = 4;

/// The cause role of each colour, and of a cell that sees both.
const COLOUR_ROLES: [u8; 2] = [1, 2];
const TRIGGER_ROLE: u8 = 3;

/// Every row, column and box as a cell mask.
const UNIT_MASKS: [u128; UNIT_COUNT] = unit_masks();

const fn unit_masks() -> [u128; UNIT_COUNT] {
    let mut masks = [0u128; UNIT_COUNT];
    let mut i = 0;
    while i < CELLS {
        masks[row_of(i)] |= 1 << i;
        masks[SIZE + col_of(i)] |= 1 << i;
        masks[2 * SIZE + box_of(i)] |= 1 << i;
        i += 1;
    }
    masks
}

/// For each cell, the cells linked to it by a unit where the digit has no other place.
pub type Links = [u128; CELLS];

/// A connected set of conjugate cells in two colours, of which exactly one colour is the digit.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Cluster {
    /// The cells of each colour, the first colour starting at the lowest cell of the cluster.
    pub colours: [u128; 2],
}

impl Cluster {
    /// Every cell of both colours.
    pub fn cells(&self) -> u128 {
        self.colours[0] | self.colours[1]
    }
}

/// For each digit, the cells where it is still a candidate.
pub(super) fn holder_masks(board: &LogicalBoard) -> [u128; SIZE] {
    let mut holders = [0u128; SIZE];
    for (i, &candidates) in board.candidates.iter().enumerate() {
        let mut digits = candidates;
        while digits != 0 {
            holders[digits.trailing_zeros() as usize] |= 1 << i;
            digits &= digits - 1;
        }
    }
    holders
}

/// The conjugate links among the cells of `holders`, the candidates of one digit.
pub(super) fn links_among(holders: u128) -> Links {
    let mut links = [0u128; CELLS];
    for unit in UNIT_MASKS {
        let in_unit = holders & unit;
        if in_unit.count_ones() == 2 {
            let a = in_unit.trailing_zeros() as usize;
            let b = 127 - in_unit.leading_zeros() as usize;
            links[a] |= 1 << b;
            links[b] |= 1 << a;
        }
    }
    links
}

/// The conjugate links of `digit` on the board.
pub fn conjugate_links(board: &LogicalBoard, digit: u8) -> Links {
    links_among(holder_masks(board)[usize::from(digit) - 1])
}

/// Two-colours every connected group of links, leaving out a group whose links close an odd loop.
pub fn colour_clusters(links: &Links) -> Vec<Cluster> {
    let mut unseen = (0..CELLS)
        .filter(|&i| links[i] != 0)
        .fold(0u128, |mask, i| mask | 1 << i);
    let mut clusters = Vec::new();
    while unseen != 0 {
        let mut colours = [unseen.isolate_lowest_one(), 0];
        let mut frontier = colours[0];
        let mut side = 0;
        let mut odd_loop = false;
        while frontier != 0 {
            let next = mask_indices(frontier).fold(0, |mask, i| mask | links[i]);
            odd_loop |= next & colours[side] != 0;
            frontier = next & !colours[1 - side];
            colours[1 - side] |= frontier;
            side = 1 - side;
        }
        unseen &= !(colours[0] | colours[1]);
        if !odd_loop {
            clusters.push(Cluster { colours });
        }
    }
    clusters
}

/// The candidates of `digit` in `cells`, as eliminations.
fn eliminations(board: &LogicalBoard, cells: u128, digit: u8) -> Vec<Elimination> {
    mask_indices(cells)
        .filter(|&i| board.candidates[i] & (1 << (digit - 1)) != 0)
        .map(|index| Elimination {
            index,
            value: digit,
        })
        .collect()
}

fn cause_cells(cluster: &Cluster, digit: u8, triggers: u128) -> Vec<CauseCell> {
    let cell = |index, role| CauseCell {
        index,
        role,
        candidates: vec![digit],
    };
    let mut cause = Vec::new();
    for (colour, role) in cluster.colours.into_iter().zip(COLOUR_ROLES) {
        cause.extend(mask_indices(colour).map(|index| cell(index, role)));
    }
    cause.extend(mask_indices(triggers).map(|index| cell(index, TRIGGER_ROLE)));
    cause
}

/// A colour that sees itself within a unit is false, and the digit goes from all of it.
fn colour_wrap(board: &LogicalBoard, cluster: &Cluster, digit: u8) -> Option<SolvingStep> {
    let false_colour = cluster
        .colours
        .into_iter()
        .find(|&colour| mask_indices(colour).any(|i| PEER_MASKS[i] & colour != 0))?;
    Some(SolvingStep {
        technique: Technique::SimpleColouring,
        placements: vec![],
        eliminations: eliminations(board, false_colour, digit),
        cause: cause_cells(cluster, digit, 0),
    })
}

/// A cell outside the cluster that sees both colours cannot be the digit, since one colour is.
fn colour_trap(board: &LogicalBoard, cluster: &Cluster, digit: u8) -> Option<SolvingStep> {
    let [first, second] = cluster.colours;
    let trapped = mask_indices(!cluster.cells() & ALL_CELLS)
        .filter(|&i| PEER_MASKS[i] & first != 0 && PEER_MASKS[i] & second != 0)
        .fold(0u128, |mask, i| mask | 1 << i);
    let eliminations = eliminations(board, trapped, digit);
    if eliminations.is_empty() {
        return None;
    }
    let triggers = eliminations.iter().fold(0, |mask, e| mask | 1 << e.index);
    Some(SolvingStep {
        technique: Technique::SimpleColouring,
        placements: vec![],
        cause: cause_cells(cluster, digit, triggers),
        eliminations,
    })
}

pub fn find_simple_colouring(board: &LogicalBoard) -> Option<SolvingStep> {
    let holders = holder_masks(board);
    for digit in 1..=MAX_DIGIT {
        for cluster in colour_clusters(&links_among(holders[usize::from(digit) - 1])) {
            if cluster.cells().count_ones() < MIN_CLUSTER {
                continue;
            }
            let step =
                colour_wrap(board, &cluster, digit).or_else(|| colour_trap(board, &cluster, digit));
            if step.is_some() {
                return step;
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_every_unit_mask_holds_nine_cells_and_each_cell_sits_in_three() {
        let masks = unit_masks();
        assert_eq!(masks, UNIT_MASKS);
        assert!(masks.iter().all(|m| m.count_ones() as usize == SIZE));
        for i in 0..CELLS {
            assert_eq!(masks.iter().filter(|&&m| m & (1 << i) != 0).count(), 3);
        }
    }
}
