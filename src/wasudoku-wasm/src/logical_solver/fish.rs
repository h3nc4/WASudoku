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

use super::LogicalBoard;
use crate::geometry::{BOX, SIZE, cell};
use crate::types::{CauseCell, Elimination, SolvingStep, Technique};

struct FishSearchContext<'a> {
    num: u8,
    valid_indices: &'a [usize],
    masks: &'a [u16; SIZE],
    size: usize,
    is_row_base: bool,
    tech_name: Technique,
}

/// Plain fish, smallest size first, and within a size by digit.
pub fn find_fish_techniques(board: &LogicalBoard) -> Option<SolvingStep> {
    // Calculate masks once for all Fish.
    // Returns row_masks[num][row] and col_masks[num][col]
    let (row_masks, col_masks) = board.get_all_fish_masks();

    const FISH_CONFIGS: [(usize, Technique); 3] = [
        (2, Technique::XWing),
        (3, Technique::Swordfish),
        (4, Technique::Jellyfish),
    ];

    for &(size, name) in &FISH_CONFIGS {
        for num in 1..=SIZE {
            if let Some(step) = check_fish(board, num, &row_masks[num], size, true, name) {
                return Some(step);
            }
            if let Some(step) = check_fish(board, num, &col_masks[num], size, false, name) {
                return Some(step);
            }
        }
    }
    None
}

/// The finned and sashimi fish, once every plain one and every cheaper pattern has failed.
pub fn find_finned_fish(board: &LogicalBoard) -> Option<SolvingStep> {
    let (row_masks, col_masks) = board.get_all_fish_masks();

    for (size, names) in [
        (2, [Technique::FinnedXWing, Technique::SashimiXWing]),
        (3, [Technique::FinnedSwordfish, Technique::SashimiSwordfish]),
    ] {
        for num in 1..=SIZE {
            let rows = FinnedSearch::new(board, num, &row_masks[num], size, true, names);
            if let Some(step) = rows.find() {
                return Some(step);
            }
            let cols = FinnedSearch::new(board, num, &col_masks[num], size, false, names);
            if let Some(step) = cols.find() {
                return Some(step);
            }
        }
    }
    None
}

/// Plain fish finder (X-Wing, Swordfish, Jellyfish)
fn check_fish(
    board: &LogicalBoard,
    num: usize,
    masks: &[u16; SIZE],
    size: usize,
    is_row_base: bool,
    tech_name: Technique,
) -> Option<SolvingStep> {
    // Filter rows/cols that have 2..size occurrences of the candidate
    let valid_indices: Vec<usize> = masks
        .iter()
        .enumerate()
        .filter(|&(_, m)| {
            let c = m.count_ones() as usize;
            c >= 2 && c <= size
        })
        .map(|(i, _)| i)
        .collect();

    if valid_indices.len() < size {
        return None;
    }

    let ctx = FishSearchContext {
        num: num as u8,
        valid_indices: &valid_indices,
        masks,
        size,
        is_row_base,
        tech_name,
    };

    // Generate combinations of 'size' indices
    // Simple recursion to iterate combinations
    find_fish_combo(board, &ctx, 0, &mut Vec::with_capacity(size))
}

fn find_fish_combo(
    board: &LogicalBoard,
    ctx: &FishSearchContext,
    start: usize,
    combo: &mut Vec<usize>,
) -> Option<SolvingStep> {
    if combo.len() == ctx.size {
        // Check if union of masks has <= size bits set
        let mut union_mask = 0;
        for &idx in combo.iter() {
            union_mask |= ctx.masks[idx];
        }

        if union_mask.count_ones() as usize <= ctx.size {
            // Strictly speaking, fish requires N lines covered by N columns/rows.
            return construct_fish_step(
                board,
                ctx.num,
                combo,
                union_mask,
                ctx.is_row_base,
                ctx.tech_name,
            );
        }
        return None;
    }

    for i in start..ctx.valid_indices.len() {
        combo.push(ctx.valid_indices[i]);
        if let Some(step) = find_fish_combo(board, ctx, i + 1, combo) {
            return Some(step);
        }
        combo.pop();
    }
    None
}

/// Constructs the step if eliminations are found.
fn construct_fish_step(
    board: &LogicalBoard,
    num: u8,
    base_indices: &[usize],
    union_mask: u16,
    is_row_base: bool,
    tech_name: Technique,
) -> Option<SolvingStep> {
    let cand_bit = 1 << (num - 1);
    let cover_indices: Vec<usize> = (0..SIZE)
        .filter(|&x| (union_mask & (1 << x)) != 0)
        .collect();

    let cause_cells = collect_fish_causes(
        board,
        cand_bit,
        num,
        base_indices,
        &cover_indices,
        is_row_base,
    );
    let eliminations = collect_fish_eliminations(
        board,
        cand_bit,
        num,
        base_indices,
        &cover_indices,
        is_row_base,
    );

    if eliminations.is_empty() {
        None
    } else {
        Some(SolvingStep {
            technique: tech_name,
            placements: vec![],
            eliminations,
            cause: cause_cells,
        })
    }
}

/// Collects the cause cells for a Fish pattern.
#[inline]
fn collect_fish_causes(
    board: &LogicalBoard,
    cand_bit: u16,
    num: u8,
    base_indices: &[usize],
    cover_indices: &[usize],
    is_row_base: bool,
) -> Vec<CauseCell> {
    let mut cause_cells = Vec::new();
    for &base_idx in base_indices {
        for &cover_idx in cover_indices {
            let cell_idx = if is_row_base {
                cell(base_idx, cover_idx)
            } else {
                cell(cover_idx, base_idx)
            };

            if board.cells[cell_idx] == 0 && (board.candidates[cell_idx] & cand_bit) != 0 {
                cause_cells.push(CauseCell {
                    index: cell_idx,
                    role: 0,
                    candidates: vec![num],
                });
            }
        }
    }
    cause_cells
}

/// Collects eliminations for a Fish pattern.
#[inline]
fn collect_fish_eliminations(
    board: &LogicalBoard,
    cand_bit: u16,
    num: u8,
    base_indices: &[usize],
    cover_indices: &[usize],
    is_row_base: bool,
) -> Vec<Elimination> {
    let mut eliminations = Vec::new();
    for &cover_idx in cover_indices {
        for orthogonal_idx in 0..SIZE {
            // Skip if this row/col is part of the base set
            if base_indices.contains(&orthogonal_idx) {
                continue;
            }

            let cell_idx = if is_row_base {
                cell(orthogonal_idx, cover_idx) // iterate rows in this col
            } else {
                cell(cover_idx, orthogonal_idx) // iterate cols in this row
            };

            if board.cells[cell_idx] == 0 && (board.candidates[cell_idx] & cand_bit) != 0 {
                eliminations.push(Elimination {
                    index: cell_idx,
                    value: num,
                });
            }
        }
    }
    eliminations
}

/// A finned or sashimi fish of one digit, one size and one orientation.
struct FinnedSearch<'a> {
    board: &'a LogicalBoard,
    num: usize,
    masks: &'a [u16; SIZE],
    size: usize,
    is_row_base: bool,
    names: [Technique; 2],
}

/// A base line, with the position mask of its fins.
#[derive(Clone, Copy)]
struct BaseLine {
    line: usize,
    fins: u16,
}

impl<'a> FinnedSearch<'a> {
    fn new(
        board: &'a LogicalBoard,
        num: usize,
        masks: &'a [u16; SIZE],
        size: usize,
        is_row_base: bool,
        names: [Technique; 2],
    ) -> Self {
        FinnedSearch {
            board,
            num,
            masks,
            size,
            is_row_base,
            names,
        }
    }

    fn cell_at(&self, line: usize, pos: usize) -> usize {
        if self.is_row_base {
            cell(line, pos)
        } else {
            cell(pos, line)
        }
    }

    /// The first choice of base lines and cover that leaves an elimination.
    fn find(&self) -> Option<SolvingStep> {
        // A base line has its cover cells and fins in one box band, so at most size + 3 candidates
        let usable: Vec<usize> = (0..SIZE)
            .filter(|&l| (2..=self.size + BOX).contains(&(self.masks[l].count_ones() as usize)))
            .collect();
        if usable.len() < self.size {
            return None;
        }
        self.choose(&usable, 0, &mut Vec::with_capacity(self.size))
    }

    /// Picks `size` base lines in ascending order, then looks for a cover of them.
    fn choose(
        &self,
        usable: &[usize],
        start: usize,
        chosen: &mut Vec<usize>,
    ) -> Option<SolvingStep> {
        if chosen.len() == self.size {
            return self.cover_of(chosen);
        }
        for (i, &line) in usable.iter().enumerate().skip(start) {
            chosen.push(line);
            let step = self.choose(usable, i + 1, chosen);
            chosen.pop();
            if step.is_some() {
                return step;
            }
        }
        None
    }

    /// Tries every cover inside the union of the base lines whose fins share one box.
    fn cover_of(&self, base: &[usize]) -> Option<SolvingStep> {
        let union = base.iter().fold(0, |m, &l| m | self.masks[l]);
        let width = union.count_ones() as usize;
        if width <= self.size || width > self.size + BOX {
            return None;
        }
        let mut cover = union;
        loop {
            if cover.count_ones() as usize == self.size
                && let Some(step) = self.construct(base, cover)
            {
                return Some(step);
            }
            if cover == 0 {
                return None;
            }
            cover = (cover - 1) & union;
        }
    }

    /// The step for `cover` when the base lines all meet it and their fins share a box.
    fn construct(&self, base: &[usize], cover: u16) -> Option<SolvingStep> {
        let lines: Vec<BaseLine> = base
            .iter()
            .map(|&line| BaseLine {
                line,
                fins: self.masks[line] & !cover,
            })
            .collect();
        let fins = lines.iter().fold(0, |m, b| m | b.fins);
        let pos_band = fins.trailing_zeros() as usize / BOX;
        let mut finned = lines.iter().filter(|b| b.fins != 0);
        let line_band = finned.clone().next().map_or(0, |b| b.line / BOX);
        let one_box =
            fins >> (pos_band * BOX) >> BOX == 0 && finned.all(|b| b.line / BOX == line_band);
        if !one_box || lines.iter().any(|b| self.masks[b.line] & cover == 0) {
            return None;
        }
        let num = self.num as u8;
        let bit = 1 << (num - 1);
        let has_candidate =
            |idx: usize| self.board.cells[idx] == 0 && self.board.candidates[idx] & bit != 0;

        let mut eliminations = Vec::new();
        for pos in (pos_band * BOX..(pos_band + 1) * BOX).filter(|&p| cover & (1 << p) != 0) {
            for line in line_band * BOX..(line_band + 1) * BOX {
                let idx = self.cell_at(line, pos);
                if !base.contains(&line) && has_candidate(idx) {
                    eliminations.push(Elimination {
                        index: idx,
                        value: num,
                    });
                }
            }
        }
        if eliminations.is_empty() {
            return None;
        }

        let mut cause = Vec::new();
        for b in &lines {
            for pos in (0..SIZE).filter(|&p| cover & (1 << p) != 0) {
                let idx = self.cell_at(b.line, pos);
                if has_candidate(idx) {
                    cause.push(CauseCell {
                        index: idx,
                        role: 0,
                        candidates: vec![num],
                    });
                }
            }
        }
        for b in &lines {
            for pos in (0..SIZE).filter(|&p| b.fins & (1 << p) != 0) {
                cause.push(CauseCell {
                    index: self.cell_at(b.line, pos),
                    role: 0,
                    candidates: vec![num],
                });
            }
        }
        // A base line reduced to one cover cell is what makes the fish a sashimi
        let sashimi = lines
            .iter()
            .any(|b| (self.masks[b.line] & cover).count_ones() == 1);
        Some(SolvingStep {
            technique: self.names[usize::from(sashimi)],
            placements: vec![],
            eliminations,
            cause,
        })
    }
}
