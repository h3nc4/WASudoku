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
    "5.6.....312..435...4.5.........81.....23.96.....26.........2.1...943..653.....2.9";
const EIGHT: &str =
    "..154.3.85..3....1.2..9..4...7.35....3.....6....41.9...7..6..5.4....3..78.2.574..";
const EIGHT_TOO: &str =
    ".....8.4.7..64.......9.5.281.9.......6.3.1.8.......1.659.1.2.......36..9.8.5.....";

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
    assert_eq!(chain(&step), [5, 68, 69, 79, 16, 11]);
    assert_eq!(eliminated(&step), [(1, 7)]);
    assert!(step.cause.iter().all(|c| c.candidates == [7]));
    assert!(is_sound_chain(&board, &step));
}

#[test]
fn test_an_eight_cell_chain_is_found_when_no_shorter_one_exists() {
    let (board, step) = first_x_chain(EIGHT);
    assert_eq!(chain(&step), [14, 50, 46, 28, 34, 70, 60, 57]);
    assert_eq!(eliminated(&step), [(21, 8)]);
    assert!(is_sound_chain(&board, &step));
    let (board, step) = first_x_chain(EIGHT_TOO);
    assert_eq!(chain(&step), [24, 22, 3, 66, 64, 46, 52, 61]);
    assert_eq!(eliminated(&step), [(60, 7)]);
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
