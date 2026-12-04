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
use wasudoku_wasm::logical_solver::{self, LogicalBoard, uniqueness};
use wasudoku_wasm::types::{SolvingStep, Technique};

type Finder = fn(&LogicalBoard) -> Option<SolvingStep>;

const NEW_FINDERS: [(Finder, Technique); 3] = [
    (
        uniqueness::find_unique_rectangle_type_2,
        Technique::UniqueRectangleType2,
    ),
    (
        uniqueness::find_unique_rectangle_type_4,
        Technique::UniqueRectangleType4,
    ),
    (
        uniqueness::find_hidden_unique_rectangle,
        Technique::HiddenUniqueRectangle,
    ),
];

/// The finders that drive a board between checks, from singles up to the rectangle types.
fn driver(strong: bool) -> Vec<Finder> {
    use logical_solver::{basic, fish, intersection, single_digit, subsets, wings};
    let mut finders: Vec<Finder> = vec![basic::find_naked_single, basic::find_hidden_single];
    if strong {
        finders.extend([
            subsets::find_naked_pair,
            subsets::find_naked_triple,
            intersection::find_pointing_subset,
            subsets::find_hidden_pair,
            subsets::find_hidden_triple,
            intersection::find_claiming_candidates,
            fish::find_fish_techniques,
            wings::find_xy_wing,
            wings::find_xyz_wing,
            single_digit::find_skyscraper,
            single_digit::find_two_string_kite,
            uniqueness::find_unique_rectangle_type_1,
            wings::find_w_wing,
        ]);
    }
    finders.extend(NEW_FINDERS.map(|(finder, _)| finder));
    finders
}

fn apply(board: &mut LogicalBoard, step: &SolvingStep) {
    for p in &step.placements {
        board.set_cell(p.index, p.value);
    }
    for e in &step.eliminations {
        board.candidates[e.index] &= !(1 << (e.value - 1));
    }
}

/// Steps `puzzle` with `finders`, checking every new finder against `solution` at every state.
fn check_states(puzzle: &Board, solution: &Board, finders: &[Finder], seen: &mut [usize; 3]) {
    let mut board = LogicalBoard::from_board(puzzle);
    loop {
        for (n, (finder, technique)) in NEW_FINDERS.iter().enumerate() {
            if let Some(step) = finder(&board) {
                seen[n] += 1;
                assert_eq!(step.technique, *technique);
                assert!(!step.eliminations.is_empty());
                for e in &step.eliminations {
                    assert_ne!(
                        solution.cells[e.index], e.value,
                        "{technique:?} removed a solution digit from {puzzle}"
                    );
                    assert!(board.candidates[e.index] & (1 << (e.value - 1)) != 0);
                }
            }
        }
        let Some(step) = finders.iter().find_map(|finder| finder(&board)) else {
            return;
        };
        apply(&mut board, &step);
    }
}

#[test]
fn test_rectangle_eliminations_keep_the_unique_solution() {
    let mut seen = [0; 3];
    for difficulty in [
        Difficulty::Medium,
        Difficulty::Hard,
        Difficulty::Expert,
        Difficulty::Extreme,
    ] {
        for seed in 0..60 {
            let (puzzle, solution) = generate::generate_with_seed(difficulty, seed);
            for strong in [false, true] {
                check_states(&puzzle, &solution, &driver(strong), &mut seen);
            }
        }
    }
    assert!(
        seen.iter().all(|&n| n > 0),
        "a finder never fired: {seen:?}"
    );
    println!("{seen:?}");
}

fn first_step(puzzle: &str, technique: Technique) -> SolvingStep {
    let board: Board = puzzle.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&board);
    let step = steps
        .into_iter()
        .find(|s| s.technique == technique)
        .unwrap();
    assert_eq!(
        step.technique.level(),
        logical_solver::TechniqueLevel::Master
    );
    step
}

fn eliminations(step: &SolvingStep) -> Vec<(usize, u8)> {
    step.eliminations
        .iter()
        .map(|e| (e.index, e.value))
        .collect()
}

fn cause(step: &SolvingStep) -> Vec<(usize, Vec<u8>)> {
    step.cause
        .iter()
        .map(|c| (c.index, c.candidates.clone()))
        .collect()
}

#[test]
fn test_unique_rectangle_type_2_strikes_the_shared_extra_digit() {
    let puzzle =
        "....9.6..89..4...3.4...3..513..68.2...........2.93..763..1...8.9...2..37..4.8....";
    let step = first_step(puzzle, Technique::UniqueRectangleType2);
    assert_eq!(eliminations(&step), [(56, 2), (78, 2), (80, 2)]);
    assert_eq!(
        cause(&step),
        [
            (33, vec![4, 9]),
            (35, vec![4, 9]),
            (60, vec![4, 9, 2]),
            (62, vec![4, 9, 2])
        ]
    );
}

#[test]
fn test_unique_rectangle_type_4_strikes_the_other_digit_from_both_roof_cells() {
    let puzzle =
        "13...5.2.8...2.1....6...8.....54...7.4..1..5.5...92.....4...6....3.6...1.5.9...43";
    let step = first_step(puzzle, Technique::UniqueRectangleType4);
    assert_eq!(eliminations(&step), [(28, 1), (46, 1)]);
    assert_eq!(
        cause(&step),
        [
            (34, vec![1, 6]),
            (52, vec![1, 6]),
            (28, vec![1, 6]),
            (46, vec![1, 6])
        ]
    );
}

#[test]
fn test_hidden_unique_rectangle_strikes_the_digit_from_the_far_corner() {
    let puzzle =
        "...678....7.1....21...9...89.5....37...3.9...83....9.12...8...47....1.2....265...";
    let step = first_step(puzzle, Technique::HiddenUniqueRectangle);
    assert_eq!(eliminations(&step), [(37, 2)]);
    assert_eq!(
        cause(&step),
        [(31, vec![1, 2]), (40, vec![1]), (28, vec![1])]
    );
}
