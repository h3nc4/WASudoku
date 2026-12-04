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

use wasudoku_wasm::generate::{self, Difficulty};
use wasudoku_wasm::geometry::PEER_MASKS;
use wasudoku_wasm::logical_solver::colouring::{conjugate_links, find_simple_colouring};
use wasudoku_wasm::logical_solver::xchain::find_x_chain;
use wasudoku_wasm::logical_solver::{self, LogicalBoard};
use wasudoku_wasm::types::{SolvingStep, Technique};

const SIX: &str =
    ".......7.59.1....3..42.3..8.3...5....194.638....9...2.3..6.94..9....1.32.8.......";
const EIGHT: &str =
    "...53.72......4..97...1...6..8...2....34.19....5...1..9...6...23..2......62.58...";
const EIGHT_TOO: &str =
    "5..4.2...4...395...395...7.......39.3.7.5.1.4.94.......5...794...639...5...1.5..6";

/// The board before the first X-Chain step of `puzzle`, and the step.
fn first_x_chain(puzzle: &str) -> (LogicalBoard, SolvingStep) {
    let mut board = LogicalBoard::from_board(&puzzle.parse().unwrap());
    let (steps, _) = logical_solver::solve_with_steps(&puzzle.parse().unwrap());
    for step in steps {
        if step.technique == Technique::XChain {
            return (board, step);
        }
        for p in &step.placements {
            board.set_cell(p.index, p.value);
        }
        for e in &step.eliminations {
            board.candidates[e.index] &= !(1 << (e.value - 1));
        }
    }
    panic!("no X-Chain step");
}

fn chain(step: &SolvingStep) -> Vec<usize> {
    step.cause.iter().map(|c| c.index).collect()
}

fn eliminated(step: &SolvingStep) -> Vec<(usize, u8)> {
    step.eliminations
        .iter()
        .map(|e| (e.index, e.value))
        .collect()
}

/// Whether the cause alternates a conjugate link and a weak link, and the eliminations see both ends.
fn is_sound_chain(board: &LogicalBoard, step: &SolvingStep) -> bool {
    let digit = step.cause[0].candidates[0];
    let links = conjugate_links(board, digit);
    let cells = chain(step);
    let holds = |i: usize| board.candidates[i] & (1 << (digit - 1)) != 0;
    let (first, last) = (cells[0], cells[cells.len() - 1]);
    cells.len().is_multiple_of(2)
        && cells.iter().all(|&i| holds(i))
        && cells.windows(2).enumerate().all(|(place, pair)| {
            if place % 2 == 0 {
                links[pair[0]] & (1 << pair[1]) != 0
            } else {
                PEER_MASKS[pair[0]] & (1 << pair[1]) != 0
            }
        })
        && step.eliminations.iter().all(|e| {
            e.value == digit
                && holds(e.index)
                && PEER_MASKS[first] & (1 << e.index) != 0
                && PEER_MASKS[last] & (1 << e.index) != 0
        })
}

#[test]
fn test_a_six_cell_chain_removes_the_digit_from_the_cell_seeing_both_ends() {
    let (board, step) = first_x_chain(SIX);
    assert_eq!(chain(&step), [50, 30, 66, 65, 56, 62]);
    assert_eq!(eliminated(&step), [(53, 7)]);
    assert!(step.cause.iter().all(|c| c.candidates == [7]));
    assert!(is_sound_chain(&board, &step));
}

#[test]
fn test_an_eight_cell_chain_is_found_when_no_shorter_one_exists() {
    let (board, step) = first_x_chain(EIGHT);
    assert_eq!(chain(&step), [16, 8, 1, 28, 27, 72, 75, 57]);
    assert_eq!(eliminated(&step), [(61, 1)]);
    assert!(is_sound_chain(&board, &step));
    let (board, step) = first_x_chain(EIGHT_TOO);
    assert_eq!(chain(&step), [17, 26, 23, 32, 49, 45, 54, 56]);
    assert_eq!(eliminated(&step), [(11, 1)]);
    assert!(is_sound_chain(&board, &step));
}

#[test]
fn test_the_cause_alternates_roles_one_and_two_along_the_chain() {
    let (_, step) = first_x_chain(EIGHT);
    let roles: Vec<u8> = step.cause.iter().map(|c| c.role).collect();
    assert_eq!(roles, [1, 2, 1, 2, 1, 2, 1, 2]);
}

#[test]
fn test_simple_colouring_finds_nothing_where_the_chain_is_found() {
    for puzzle in [SIX, EIGHT, EIGHT_TOO] {
        let (board, step) = first_x_chain(puzzle);
        assert!(find_simple_colouring(&board).is_none());
        assert_eq!(find_x_chain(&board).unwrap(), step);
    }
}

#[test]
fn test_a_board_with_no_chain_gives_none() {
    let board = LogicalBoard::from_board(&SIX.parse().unwrap());
    assert!(find_x_chain(&board).is_none());
}

#[test]
fn test_every_chain_step_is_sound_and_agrees_with_the_unique_solution() {
    let mut seen = 0;
    for (difficulty, seeds) in [(Difficulty::Expert, 0..40), (Difficulty::Extreme, 0..400)] {
        for seed in seeds {
            let (puzzle, solution) = generate::generate_with_seed(difficulty, seed);
            let mut board = LogicalBoard::from_board(&puzzle);
            let (steps, _) = logical_solver::solve_with_steps(&puzzle);
            for step in steps {
                if step.technique == Technique::XChain {
                    seen += 1;
                    assert!((6..=8).contains(&step.cause.len()), "{difficulty:?} {seed}");
                    assert!(is_sound_chain(&board, &step), "{difficulty:?} {seed}");
                    assert!(find_simple_colouring(&board).is_none());
                }
                for e in &step.eliminations {
                    assert_ne!(solution.cells[e.index], e.value, "{difficulty:?} {seed}");
                    board.candidates[e.index] &= !(1 << (e.value - 1));
                }
                for p in &step.placements {
                    assert_eq!(solution.cells[p.index], p.value, "{difficulty:?} {seed}");
                    board.set_cell(p.index, p.value);
                }
            }
        }
    }
    assert!(seen >= 10, "only {seen} chain steps ran");
}
