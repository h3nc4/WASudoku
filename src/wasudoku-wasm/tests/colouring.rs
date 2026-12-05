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

use wasudoku_wasm::board::Board;
use wasudoku_wasm::generate::{self, Difficulty};
use wasudoku_wasm::geometry::{CELLS, PEER_MASKS};
use wasudoku_wasm::logical_solver::colouring::{
    Cluster, Links, colour_clusters, conjugate_links, find_simple_colouring,
};
use wasudoku_wasm::logical_solver::{self, LogicalBoard};
use wasudoku_wasm::solver;
use wasudoku_wasm::types::{SolvingStep, Technique};

const WRAP: &str =
    "..41.92...7..6....2....4.7..4..2.63.6.......1.31.4..8..8.5....6....3..4...64.87..";
const TRAP: &str =
    "..7......5...43.9..4.6..5..97...5.3...2...7...3.2...61..1..2.5..5.43...6......2..";

fn first_colouring(puzzle: &str) -> SolvingStep {
    let (steps, _) = logical_solver::solve_with_steps(&puzzle.parse().unwrap());
    steps
        .into_iter()
        .find(|s| s.technique == Technique::SimpleColouring)
        .expect("a Simple Colouring step")
}

fn cells_with_role(step: &SolvingStep, role: u8) -> Vec<usize> {
    step.cause
        .iter()
        .filter(|c| c.role == role)
        .map(|c| c.index)
        .collect()
}

fn eliminated(step: &SolvingStep) -> Vec<(usize, u8)> {
    step.eliminations
        .iter()
        .map(|e| (e.index, e.value))
        .collect()
}

#[test]
fn test_colour_wrap_removes_the_digit_from_a_whole_colour() {
    let step = first_colouring(WRAP);
    assert_eq!(
        eliminated(&step),
        [(16, 9), (37, 9), (51, 9), (60, 9), (63, 9), (76, 9)]
    );
    assert!(cells_with_role(&step, 3).is_empty());
    let false_colour = cells_with_role(&step, 1);
    assert_eq!(false_colour.len(), 6);
    assert!(
        step.eliminations
            .iter()
            .all(|e| false_colour.contains(&e.index))
    );
    let true_colour = cells_with_role(&step, 2);
    assert_eq!(true_colour.len(), 4);
    assert!(
        false_colour
            .iter()
            .any(|&a| false_colour.iter().any(|&b| PEER_MASKS[a] & (1 << b) != 0))
    );
    assert!(step.cause.iter().all(|c| c.candidates == [9]));
}

#[test]
fn test_colour_trap_removes_the_digit_from_a_cell_seeing_both_colours() {
    let step = first_colouring(TRAP);
    assert_eq!(eliminated(&step), [(79, 4)]);
    assert_eq!(cells_with_role(&step, 3), [79]);
    let first = cells_with_role(&step, 1);
    let second = cells_with_role(&step, 2);
    assert_eq!(first.len() + second.len(), 4);
    let sees = |colour: &[usize]| colour.iter().any(|&c| PEER_MASKS[79] & (1 << c) != 0);
    assert!(sees(&first) && sees(&second));
}

#[test]
fn test_every_colouring_step_agrees_with_the_unique_solution() {
    let mut seen = 0;
    for (difficulty, seeds) in [
        (Difficulty::Hard, 0..120),
        (Difficulty::Expert, 0..12),
        (Difficulty::Extreme, 0..250),
    ] {
        for seed in seeds {
            let (puzzle, solution) = generate::generate_with_seed(difficulty, seed);
            let (steps, _) = logical_solver::solve_with_steps(&puzzle);
            for step in &steps {
                for e in &step.eliminations {
                    assert_ne!(solution.cells[e.index], e.value, "{difficulty:?} {seed}");
                }
                for p in &step.placements {
                    assert_eq!(solution.cells[p.index], p.value, "{difficulty:?} {seed}");
                }
                seen += usize::from(step.technique == Technique::SimpleColouring);
            }
        }
    }
    assert!(seen >= 15, "only {seen} colouring steps ran");
}

#[test]
fn test_colouring_holds_on_boards_without_a_given_solution() {
    for puzzle in [WRAP, TRAP] {
        let mut board: Board = puzzle.parse().unwrap();
        assert_eq!(solver::count_solutions(&board), 1);
        assert!(solver::solve(&mut board));
        let step = first_colouring(puzzle);
        assert!(
            step.eliminations
                .iter()
                .all(|e| board.cells[e.index] != e.value)
        );
    }
}

fn board_with(digit: u8, cells: &[usize]) -> LogicalBoard {
    let mut board = LogicalBoard {
        cells: [0; CELLS],
        candidates: [0; CELLS],
    };
    for &cell in cells {
        board.candidates[cell] = 1 << (digit - 1);
    }
    board
}

#[test]
fn test_conjugate_links_pair_the_two_holders_of_a_unit() {
    let board = board_with(3, &[0, 4, 28, 34]);
    let links = conjugate_links(&board, 3);
    assert_eq!(links[0], 1 << 4);
    assert_eq!(links[4], 1 << 0);
    assert_eq!(links[28], 1 << 34);
    assert!(conjugate_links(&board, 4).iter().all(|&l| l == 0));
}

#[test]
fn test_a_path_of_links_splits_into_two_colours() {
    let mut links: Links = [0; CELLS];
    for (a, b) in [(0, 1), (1, 2), (2, 3)] {
        links[a] |= 1 << b;
        links[b] |= 1 << a;
    }
    assert_eq!(
        colour_clusters(&links),
        [Cluster {
            colours: [0b0101, 0b1010]
        }]
    );
    assert_eq!(colour_clusters(&links)[0].cells(), 0b1111);
}

#[test]
fn test_an_odd_loop_of_links_gets_no_colouring() {
    let mut links: Links = [0; CELLS];
    for (a, b) in [(0, 1), (1, 2), (2, 0), (10, 11)] {
        links[a] |= 1 << b;
        links[b] |= 1 << a;
    }
    let clusters = colour_clusters(&links);
    assert_eq!(clusters.len(), 1);
    assert_eq!(clusters[0].cells(), (1 << 10) | (1 << 11));
}

#[test]
fn test_a_cluster_under_four_cells_is_left_to_the_kite() {
    let board = board_with(5, &[0, 4, 28, 34, 36]);
    assert!(find_simple_colouring(&board).is_none());
}
