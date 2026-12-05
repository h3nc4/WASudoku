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

//! X-Chain, one digit's chain of cells that alternates conjugate links and weak links.

use super::colouring::{Links, holder_masks, links_among};
use super::{LogicalBoard, mask_indices};
use crate::geometry::{CELLS, MAX_DIGIT, PEER_MASKS};
use crate::types::{CauseCell, Elimination, SolvingStep, Technique};

/// The fewest cells a chain needs, since a shorter one is a Skyscraper or a Two-String Kite.
const MIN_CELLS: usize = 6;

/// The most cells a chain may have, since 30000 generated puzzles turned up none of 10.
const MAX_CELLS: usize = 8;

/// The cause role of a cell on an even place of the chain, and of one on an odd place.
const CHAIN_ROLES: [u8; 2] = [1, 2];

struct Search<'a> {
    links: &'a Links,
    /// The cells with a conjugate link, which are the only ones a chain can pass through.
    linked: u128,
    holders: u128,
}

impl Search<'_> {
    /// Grows `path`, which ends on a conjugate link, until it has `target` cells.
    /// Returns the cells that see both ends once it does, if there are any.
    fn extend(&self, path: &mut Vec<usize>, used: u128, target: usize) -> Option<u128> {
        let last = path[path.len() - 1];
        if path.len() == target {
            let trapped = PEER_MASKS[path[0]] & PEER_MASKS[last] & self.holders & !used;
            return (trapped != 0).then_some(trapped);
        }
        for weak in mask_indices(PEER_MASKS[last] & self.linked & !used) {
            for strong in mask_indices(self.links[weak] & !used) {
                path.extend([weak, strong]);
                let used = used | 1 << weak | 1 << strong;
                let found = self.extend(path, used, target);
                if found.is_some() {
                    return found;
                }
                path.truncate(path.len() - 2);
            }
        }
        None
    }
}

/// The shortest alternating chain over the conjugate links among `holders`, and the cells that see both ends.
fn chain_for(holders: u128) -> Option<(Vec<usize>, u128)> {
    let links = links_among(holders);
    let search = Search {
        links: &links,
        linked: (0..CELLS)
            .filter(|&i| links[i] != 0)
            .fold(0, |mask, i| mask | 1 << i),
        holders,
    };
    for target in (MIN_CELLS..=MAX_CELLS).step_by(2) {
        for start in mask_indices(search.linked) {
            for strong in mask_indices(links[start]) {
                let mut path = vec![start, strong];
                let used = 1 << start | 1 << strong;
                if let Some(trapped) = search.extend(&mut path, used, target) {
                    return Some((path, trapped));
                }
            }
        }
    }
    None
}

/// A chain of 6 to 8 cells whose ends cannot both hold the digit, with role 1 on even places and 2 on odd.
/// Simple Colouring runs first and takes any chain it settles.
pub fn find_x_chain(board: &LogicalBoard) -> Option<SolvingStep> {
    let holders = holder_masks(board);
    for digit in 1..=MAX_DIGIT {
        let Some((path, trapped)) = chain_for(holders[usize::from(digit) - 1]) else {
            continue;
        };
        return Some(SolvingStep {
            technique: Technique::XChain,
            placements: vec![],
            eliminations: mask_indices(trapped)
                .map(|index| Elimination {
                    index,
                    value: digit,
                })
                .collect(),
            cause: path
                .iter()
                .enumerate()
                .map(|(place, &index)| CauseCell {
                    index,
                    role: CHAIN_ROLES[place % 2],
                    candidates: vec![digit],
                })
                .collect(),
        });
    }
    None
}
