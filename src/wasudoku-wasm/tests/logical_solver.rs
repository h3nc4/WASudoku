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
use wasudoku_wasm::geometry::PEER_MASKS;
use wasudoku_wasm::logical_solver::{self, LogicalBoard, TechniqueLevel, analyze_difficulty};
use wasudoku_wasm::solver;
use wasudoku_wasm::types::{CauseCell, Elimination, SolvingStep, Technique};

fn board_from_str(s: &str) -> LogicalBoard {
    let simple_board: Board = s.parse().unwrap();
    LogicalBoard::from_board(&simple_board)
}

fn assert_nth_logical_step(
    puzzle_str: &str,
    step_index: usize,
    expected_technique: Technique,
) -> SolvingStep {
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    assert!(
        steps.len() > step_index,
        "Expected at least {} steps, but got {}",
        step_index + 1,
        steps.len()
    );
    let step = &steps[step_index];

    assert_eq!(step.technique, expected_technique);

    step.clone()
}

#[test]
fn test_candidate_initialization() {
    let puzzle_str =
        "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79";
    let board = board_from_str(puzzle_str);

    assert_eq!(board.candidates[0], 0);

    let mask_for_5 = 1 << 4;
    assert_eq!(board.candidates[2] & mask_for_5, 0);

    let mask_for_1 = 1 << 0;
    assert_ne!(board.candidates[2] & mask_for_1, 0);
}

#[test]
fn test_naked_single_step_generation() {
    let puzzle_str =
        "...2..7...5..96832.8.7....641.....78.2..745..7.31854....2531..4.3164..5...9...61.";
    let first_step = assert_nth_logical_step(puzzle_str, 0, Technique::NakedSingle);

    assert_eq!(first_step.placements[0].index, 9);
    assert_eq!(first_step.placements[0].value, 1);

    let has_elimination_for_cell_0 = first_step
        .eliminations
        .iter()
        .any(|e| e.index == 0 && e.value == 1);
    assert!(
        has_elimination_for_cell_0,
        "Expected elimination of 1 at index 0"
    );
}

#[test]
fn test_hidden_single_detection_in_box() {
    let puzzle_str =
        ".38.917.571...38.9...78.3419738526148649175325213..9781..67..83386.29.57..7.38.96";
    let first_step = assert_nth_logical_step(puzzle_str, 0, Technique::HiddenSingle);

    assert_eq!(first_step.placements[0].index, 0);
    assert_eq!(first_step.placements[0].value, 4);

    let elims: Vec<&Elimination> = first_step
        .eliminations
        .iter()
        .filter(|e| e.index == 0)
        .collect();
    assert_eq!(elims.len(), 2, "Expected 2 eliminations from cell 0");
    assert!(elims.iter().any(|e| e.value == 2));
    assert!(elims.iter().any(|e| e.value == 6));
}

#[test]
fn test_hidden_single_with_naked_single_scenario() {
    // Manually construct a scenario where a cell is a Hidden Single but has no other candidates.
    let puzzle_str =
        ".23456789456789123789123456214365897365897214897214365531642978642978531978531642";
    let board = board_from_str(puzzle_str);

    // Call find_hidden_single directly
    let step = logical_solver::basic::find_hidden_single(&board);

    assert!(step.is_some());
    let s = step.unwrap();
    assert_eq!(s.technique, Technique::HiddenSingle);
    assert_eq!(s.placements[0].index, 0);
    assert_eq!(s.placements[0].value, 1);

    let self_elims = s.eliminations.iter().filter(|e| e.index == 0).count();
    assert_eq!(
        self_elims, 0,
        "Should have 0 internal eliminations because other_cands was 0"
    );
}

#[test]
fn test_naked_pair_detection() {
    let puzzle_str =
        ".....8..5..97...1..1.....687.51..........3..46......57.6...5.9..8........4.9.....";
    let step = assert_nth_logical_step(puzzle_str, 31, Technique::NakedPair);

    assert_eq!(step.cause.len(), 2);
    assert!(step.cause.iter().any(|c| c.index == 14));
    assert!(step.cause.iter().any(|c| c.index == 32));

    let mut cause_cands = step.cause[0].candidates.clone();
    cause_cands.sort();
    assert_eq!(cause_cands, vec![4, 6]);

    assert!(
        step.eliminations
            .iter()
            .any(|e| e.index == 68 && e.value == 4)
    );
}

#[test]
fn test_pointing_pair_detection() {
    let puzzle_str =
        ".....8..5..97...1..1.....687.51..........3..46......57.6...5.9..8........4.9.....";
    let step = assert_nth_logical_step(puzzle_str, 32, Technique::PointingPair);

    assert_eq!(step.cause.len(), 2);
    assert!(step.cause.iter().any(|c| c.index == 15));
    assert!(step.cause.iter().any(|c| c.index == 17));
    assert_eq!(step.cause[0].candidates, vec![2]);

    assert!(
        step.eliminations
            .iter()
            .any(|e| e.index == 13 && e.value == 2)
    );
}

#[test]
fn test_claiming_candidate_detection() {
    let puzzle_str =
        "7356814..681492.3.4..7356813.71..9.894..73.1.1....937.5.4318...8.392.15.21.5.78.3";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let step = steps
        .iter()
        .find(|s| s.technique == Technique::ClaimingCandidate)
        .expect("Expected a ClaimingCandidate step");

    assert!(!step.eliminations.is_empty());
    assert!(step.cause.len() >= 2);
}

#[test]
fn test_hidden_pair_detection() {
    let puzzle_str =
        "538421769421769...769538....8.17.6.2..29........28.3..857312946...6.71...1.8...7.";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let has_hidden_pair = steps.iter().any(|s| s.technique == Technique::HiddenPair);
    assert!(has_hidden_pair, "Expected HiddenPair technique usage");
}

#[test]
fn test_naked_triple_detection() {
    let puzzle_str =
        ".613.5.8.3.5.8.26..8..6.3.561254....8....615.5..9.....12..5...893....5..75...2.4.";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let has_naked_triple = steps.iter().any(|s| s.technique == Technique::NakedTriple);
    assert!(has_naked_triple, "Expected NakedTriple technique usage");
}

#[test]
fn test_pointing_triple_detection() {
    let puzzle_str =
        "6...5481.9.48136..81.62...42.648....18.36274.4..5.1268.68..5...5.2.38..6..1..658.";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let has_pointing_triple = steps
        .iter()
        .any(|s| s.technique == Technique::PointingTriple);
    assert!(
        has_pointing_triple,
        "Expected PointingTriple technique usage"
    );
}

#[test]
fn test_x_wing_detection() {
    let puzzle_str =
        "3..6148726148723958723956......86......2.95....6.5...85..9..2...6..2..5.24756.1.9";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let step = steps
        .iter()
        .find(|s| s.technique == Technique::XWing)
        .expect("Expected an X-Wing step");

    let x_wing_val = step.cause[0].candidates[0];
    assert_eq!(x_wing_val, 3, "X-Wing should be for candidate 3");
    assert!(
        !step.eliminations.is_empty(),
        "X-Wing should yield eliminations"
    );
}

#[test]
fn test_swordfish_detection() {
    let puzzle_str =
        "4..6...95.2..95478.954..6..........2.125.7.3.3..2......417.256.26795....53..64..7";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let has_swordfish = steps.iter().any(|s| s.technique == Technique::Swordfish);
    assert!(has_swordfish, "Expected Swordfish technique usage");
}

#[test]
fn test_xy_wing_detection() {
    let puzzle_str =
        "68.5172.451.2946....468351.8.67.59419.14683.5.451.986..628.14..1.89427.64..3.61..";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let has_xy_wing = steps.iter().any(|s| s.technique == Technique::XyWing);
    assert!(has_xy_wing, "Expected XY-Wing technique usage");
}

#[test]
fn test_xyz_wing_detection() {
    let puzzle_str =
        ".92..175.5..2....8....3.2...75..496.2...6..75.697...3...8.9..2.7....3.899.38...4.";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let has_xyz_wing = steps.iter().any(|s| s.technique == Technique::XyzWing);
    assert!(has_xyz_wing, "Expected XYZ-Wing technique usage");
}

#[test]
fn test_skyscraper_detection() {
    let puzzle_str =
        ".89.2....2..5.94.8...8..9.21629875..5..4.2.89948....2.79.2.83..32.6..89.8...9.2..";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let has_skyscraper = steps.iter().any(|s| s.technique == Technique::Skyscraper);
    assert!(has_skyscraper, "Expected Skyscraper technique usage");
}

#[test]
fn test_two_string_kite_detection() {
    let puzzle_str =
        ".89.2....2..5.94.8...8..9.21629875..5..4.2.89948....2.79.2.83..32.6..89.8...9.2..";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let has_kite = steps
        .iter()
        .any(|s| s.technique == Technique::TwoStringKite);
    assert!(has_kite, "Expected Two-String Kite technique usage");
}

type Cells = Vec<(usize, usize)>;

/// A board whose only candidates are the digit 1 in the given `(row, column)` cells.
fn sparse_board(ones: &[(usize, usize)]) -> LogicalBoard {
    let mut board = board_from_str(&".".repeat(81));
    board.candidates = [0; 81];
    for &(row, col) in ones {
        board.candidates[row * 9 + col] = 1;
    }
    board
}

/// The step on a sparse board as `(cause cells, struck cell)`, with each cell as `(row, column)`.
fn empty_rectangle_on(ones: &[(usize, usize)]) -> Option<(Cells, Cells)> {
    let step = logical_solver::single_digit::find_empty_rectangle(&sparse_board(ones))?;
    assert_eq!(step.technique, Technique::EmptyRectangle);
    assert!(step.placements.is_empty());
    assert!(step.cause.iter().all(|c| c.candidates == [1]));
    let at = |index: usize| (index / 9, index % 9);
    Some((
        step.cause.iter().map(|c| at(c.index)).collect(),
        step.eliminations
            .iter()
            .map(|e| {
                assert_eq!(e.value, 1);
                at(e.index)
            })
            .collect(),
    ))
}

#[test]
fn test_empty_rectangle_reads_a_column_link() {
    // Box 1 holds a 1 only in row 2 and column 2 of its own cells, and column 6 links rows 2 and 7.
    let ones = [(1, 0), (2, 1), (1, 5), (6, 5), (6, 1)];
    let (cause, struck) = empty_rectangle_on(&ones).unwrap();
    assert_eq!(cause, [(1, 0), (2, 1), (1, 5), (6, 5)]);
    assert_eq!(struck, [(6, 1)]);
}

#[test]
fn test_empty_rectangle_reads_a_row_link() {
    let ones = [(0, 1), (1, 2), (5, 1), (5, 6), (1, 6), (8, 6)];
    let (cause, struck) = empty_rectangle_on(&ones).unwrap();
    assert_eq!(cause, [(0, 1), (1, 2), (5, 1), (5, 6)]);
    assert_eq!(struck, [(1, 6)]);
}

#[test]
fn test_empty_rectangle_needs_a_cross_of_two_lines() {
    // One row of the box is a Pointing Pair, and a column of the box is one too.
    assert!(empty_rectangle_on(&[(1, 0), (1, 1), (1, 5), (6, 5), (6, 1)]).is_none());
    assert!(empty_rectangle_on(&[(0, 1), (1, 1), (1, 5), (6, 5), (6, 1)]).is_none());
    // A third cell off the cross leaves no empty rectangle.
    assert!(empty_rectangle_on(&[(1, 0), (2, 1), (0, 2), (1, 5), (6, 5), (6, 1)]).is_none());
}

#[test]
fn test_empty_rectangle_needs_a_strong_link_leaving_the_box() {
    // The far end sits in a row of the box, so it is a cell of the rectangle and not outside it.
    assert!(empty_rectangle_on(&[(1, 0), (2, 1), (1, 5), (0, 5)]).is_none());
    // Neither end of the link lies in the row of the cross.
    assert!(empty_rectangle_on(&[(1, 0), (2, 1), (4, 5), (6, 5), (6, 1)]).is_none());
    // The column holds a third cell, which is no strong link.
    assert!(
        empty_rectangle_on(&[(1, 0), (2, 1), (1, 5), (6, 5), (8, 5), (6, 1), (6, 8)]).is_none()
    );
    // The link sits in a column of the box.
    assert!(empty_rectangle_on(&[(1, 0), (2, 1), (1, 2), (6, 2), (6, 1)]).is_none());
    // The cell to strike is no candidate.
    assert!(empty_rectangle_on(&[(1, 0), (2, 1), (1, 5), (6, 5)]).is_none());
}

#[test]
fn test_empty_rectangle_eliminations_match_the_unique_solution() {
    let mut found = 0;
    for seed in 0..40 {
        for difficulty in [Difficulty::Medium, Difficulty::Hard, Difficulty::Expert] {
            let (puzzle, solution) = generate::generate_with_seed(difficulty, seed);
            let (steps, _) = logical_solver::solve_with_steps(&puzzle);
            let mut board = LogicalBoard::from_board(&puzzle);
            for step in steps {
                if let Some(er) = logical_solver::single_digit::find_empty_rectangle(&board) {
                    found += 1;
                    for e in &er.eliminations {
                        assert_ne!(
                            solution.cells[e.index], e.value,
                            "struck the answer of cell {} in {puzzle}",
                            e.index
                        );
                    }
                }
                for p in &step.placements {
                    board.set_cell(p.index, p.value);
                }
                for e in &step.eliminations {
                    board.candidates[e.index] &= !(1 << (e.value - 1));
                }
            }
        }
    }
    assert!(found > 0, "No Empty Rectangle turned up to check.");
}

const EMPTY_RECTANGLE_PUZZLE: &str =
    "78.24.3...49..1...3....5....5......4.3.1.8.9.9......7....8....6...6..95...6.27.38";

#[test]
fn test_empty_rectangle_is_the_first_advanced_step_of_a_generated_puzzle() {
    // Box 6 keeps a 1 only in row 4 and column 7, and row 9 holds the only other 1s at R9C1 and R9C7.
    let step = assert_nth_logical_step(EMPTY_RECTANGLE_PUZZLE, 5, Technique::EmptyRectangle);
    assert_eq!(
        step.eliminations,
        [Elimination {
            index: 27,
            value: 1
        }]
    );
    assert_eq!(
        step.cause.iter().map(|c| c.index).collect::<Vec<_>>(),
        [33, 51, 34, 78, 72]
    );

    let board: Board = EMPTY_RECTANGLE_PUZZLE.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&board);
    assert!(
        steps[..5]
            .iter()
            .all(|s| s.technique.level() < TechniqueLevel::Advanced)
    );
}

#[test]
fn test_jellyfish_detection() {
    // A known pattern that requires a Jellyfish.
    let puzzle_str =
        "4..2....9..16...7..8.4....17.4....9.....4.....9....7.65....3.2..2...61..9....4..7";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let has_jellyfish = steps.iter().any(|s| s.technique == Technique::Jellyfish);
    assert!(has_jellyfish, "Expected Jellyfish technique usage");
}

#[test]
fn test_unique_rectangle_type1_detection() {
    // A specific layout that has a deadly pattern UR Type 1
    let puzzle_str =
        "9....83....832..6......475..4.....1.2...9...7.1.....9..936......7..138....24....6";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let has_ur = steps
        .iter()
        .any(|s| s.technique == Technique::UniqueRectangleType1);
    assert!(has_ur, "Expected Unique Rectangle Type 1 technique usage");
}

#[test]
fn test_w_wing_detection() {
    // Puzzle known to require W-Wing
    let puzzle_str =
        "48.3............71.2.......7.5....6....2..8.............1.76...3.....4......5....";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);

    let has_w_wing = steps.iter().any(|s| s.technique == Technique::WWing);
    assert!(has_w_wing, "Expected W-Wing technique usage");
}

#[test]
fn test_als_xz_detection() {
    // Strikes 8 from every cell that sees all the 8s of both almost locked sets
    let puzzle_str =
        "6.7..5...2.51...9..4....2.....51.4.3...8.9...5.2.74.....1....2..2...15.6...7..3.9";
    let initial_board: Board = puzzle_str.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&initial_board);
    let step = steps
        .iter()
        .find(|s| s.technique == Technique::AlsXz)
        .expect("Expected ALS-XZ technique usage");

    assert_eq!(step.technique.level(), TechniqueLevel::Master);
    assert!(step.placements.is_empty());
    assert_eq!(step.eliminations.len(), 2);
    assert!(step.eliminations.iter().all(|e| e.value == 8));
    let role = |k| step.cause.iter().filter(|c| c.role == k).count();
    assert_eq!((role(0), role(1) + role(2), role(3) >= 2), (0, 2, true));
    assert!(
        step.cause
            .iter()
            .filter(|c| c.role == 3)
            .all(|c| c.candidates.len() == 1)
    );
}

#[test]
fn test_als_xz_never_strikes_a_solution_digit() {
    let mut found = 0;
    for seed in 0..400 {
        let (puzzle, solution) = generate::generate_with_seed(Difficulty::Extreme, seed);
        let (steps, _) = logical_solver::solve_with_steps(&puzzle);
        for step in steps.iter().filter(|s| s.technique == Technique::AlsXz) {
            found += 1;
            assert!(!step.eliminations.is_empty());
            for e in &step.eliminations {
                assert_ne!(solution.cells[e.index], e.value, "{puzzle} step {step:?}");
            }
        }
    }
    assert!(found > 100, "Only {found} ALS-XZ steps in 400 puzzles");
}

#[test]
fn test_logical_board_set_cell_returns_false_if_filled() {
    let mut board = LogicalBoard {
        cells: [0; 81],
        candidates: [0; 81],
    };
    board.cells[0] = 5;
    let result = board.set_cell(0, 1);
    assert!(
        !result,
        "set_cell should return false if cell is already filled"
    );
}

#[test]
fn test_analyze_difficulty_classification() {
    let steps = vec![
        SolvingStep {
            technique: Technique::Jellyfish,
            placements: vec![],
            eliminations: vec![],
            cause: vec![],
        },
        SolvingStep {
            technique: Technique::UniqueRectangleType1,
            placements: vec![],
            eliminations: vec![],
            cause: vec![],
        },
        SolvingStep {
            technique: Technique::WWing,
            placements: vec![],
            eliminations: vec![],
            cause: vec![],
        },
    ];

    let stats = analyze_difficulty(&steps);

    assert_eq!(stats.max_level, TechniqueLevel::Master);
    assert_eq!(stats.master_count, 3);
}

#[test]
fn test_hidden_triple_found() {
    // Construct a logical board where {1, 2, 3} form a Hidden Triple in Row 0.

    let mut board = LogicalBoard {
        cells: [0; 81],
        candidates: [0; 81],
    };

    // Initialize Row 0 indices manually since ROW_UNITS is not pub
    let row_indices: Vec<usize> = (0..9).collect();

    // Set cells 0, 1, 2 to contain {1, 2, 3} + {9}
    // {1,2,3,9} = 1 | 2 | 4 | 256 = 263
    let hidden_mask = 1 | 2 | 4 | 256;
    board.candidates[row_indices[0]] = hidden_mask;
    board.candidates[row_indices[1]] = hidden_mask;
    board.candidates[row_indices[2]] = hidden_mask;

    // Set other cells in Row 0 to contain only {4, 5, 6, 7, 8} (Mask: 496)
    // {4,5,6,7,8} = 8 | 16 | 32 | 64 | 128 = 248
    let other_mask = 8 | 16 | 32 | 64 | 128;
    for &idx in &row_indices[3..9] {
        board.candidates[idx] = other_mask;
    }

    // Fill the rest of the board with empty/full candidates to avoid interference
    // ALL_CANDIDATES is 0b111111111 = 511
    board.candidates[9..81].fill(511);

    let step =
        logical_solver::subsets::find_hidden_triple(&board).expect("Should find HiddenTriple");

    assert_eq!(step.technique, Technique::HiddenTriple);
    assert_eq!(step.cause.len(), 3);
    // Should eliminate '9' from cells 0, 1, 2
    assert_eq!(step.eliminations.len(), 3);
    assert!(step.eliminations.iter().all(|e| e.value == 9));
}

#[test]
fn test_naked_quad_found() {
    let mut board = LogicalBoard {
        cells: [0; 81],
        candidates: [511; 81],
    };
    // Row 0 cells 0 to 3 each have two candidates, all within {1, 2, 3, 4}
    board.candidates[0] = 1 | 2;
    board.candidates[1] = 2 | 4;
    board.candidates[2] = 4 | 8;
    board.candidates[3] = 1 | 8;

    let step = logical_solver::subsets::find_naked_quad(&board).expect("Should find NakedQuad");

    assert_eq!(step.technique, Technique::NakedQuad);
    assert_eq!(step.cause.len(), 4);
    assert!(step.cause.iter().all(|c| c.candidates == [1, 2, 3, 4]));
    // The other five cells of the row lose all four digits
    assert_eq!(step.eliminations.len(), 20);
    assert!(step.eliminations.iter().all(|e| (4..9).contains(&e.index)));
}

#[test]
fn test_hidden_quad_found() {
    let mut board = LogicalBoard {
        cells: [0; 81],
        candidates: [511; 81],
    };
    // {1, 2, 3, 4} fit only the first four cells of row 0, which also hold a 9
    board.candidates[..4].fill(1 | 2 | 4 | 8 | 256);
    board.candidates[4..9].fill(16 | 32 | 64 | 128 | 256);

    let step = logical_solver::subsets::find_hidden_quad(&board).expect("Should find HiddenQuad");

    assert_eq!(step.technique, Technique::HiddenQuad);
    assert_eq!(step.cause.len(), 4);
    assert_eq!(step.eliminations.len(), 4);
    assert!(
        step.eliminations
            .iter()
            .all(|e| e.value == 9 && e.index < 4)
    );
}

#[test]
fn test_quad_levels() {
    assert_eq!(Technique::NakedQuad.level(), TechniqueLevel::Advanced);
    assert_eq!(Technique::HiddenQuad.level(), TechniqueLevel::Master);
}

#[test]
fn test_naked_quad_is_the_first_advanced_step_of_a_real_grid() {
    let puzzle =
        "24.18....1...3...6..5.......6...1..8.9.5.4.7.7..8...2.......5..8...5...2....12.94";
    let step = assert_nth_logical_step(puzzle, 9, Technique::NakedQuad);
    assert_eq!(step.cause.len(), 4);

    let board: Board = puzzle.parse().unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&board);
    assert!(
        steps[..9]
            .iter()
            .all(|s| s.technique.level() <= TechniqueLevel::Basic)
    );
    let (stats, _) = logical_solver::grade(&board, TechniqueLevel::Advanced);
    assert_eq!(stats.max_level, TechniqueLevel::Advanced);
    assert!(stats.advanced_count >= 1);
    assert_eq!(
        logical_solver::grade(&board, TechniqueLevel::Intermediate)
            .0
            .advanced_count,
        0
    );
}

#[test]
fn test_hidden_quad_is_found_in_a_real_grid() {
    let puzzle =
        "....27.....7..35.649.....2.1...48.3...........3.26...4.5.....892.19..7.....68....";
    let step = assert_nth_logical_step(puzzle, 15, Technique::HiddenQuad);
    assert_eq!(step.cause.len(), 4);

    let board: Board = puzzle.parse().unwrap();
    assert_eq!(
        logical_solver::grade(&board, TechniqueLevel::Advanced)
            .0
            .master_count,
        0
    );
    let (stats, _) = logical_solver::grade(&board, TechniqueLevel::Master);
    assert_eq!(stats.max_level, TechniqueLevel::Master);
    assert_eq!(stats.master_count, 4);
}

const GOLDEN_PUZZLES: [&str; 24] = [
    ".....8..5..97...1..1.....687.51..........3..46......57.6...5.9..8........4.9.....",
    "538421769421769...769538....8.17.6.2..29........28.3..857312946...6.71...1.8...7.",
    ".613.5.8.3.5.8.26..8..6.3.561254....8....615.5..9.....12..5...893....5..75...2.4.",
    "4..6...95.2..95478.954..6..........2.125.7.3.3..2......417.256.26795....53..64..7",
    "68.5172.451.2946....468351.8.67.59419.14683.5.451.986..628.14..1.89427.64..3.61..",
    ".92..175.5..2....8....3.2...75..496.2...6..75.697...3...8.9..2.7....3.899.38...4.",
    ".89.2....2..5.94.8...8..9.21629875..5..4.2.89948....2.79.2.83..32.6..89.8...9.2..",
    "4..2....9..16...7..8.4....17.4....9.....4.....9....7.65....3.2..2...61..9....4..7",
    ".....3....4.91.7..9.6....43.2......4...675...3......7.27....6.1..5.69.2....2.....",
    "3........97..1....6..583...2.....9..5..621..3..8.....5...435..2....9..56........1",
    "5286...4913649..257942.563....1..2....78263....25.9.6.24.3..9768.97.2413.7.9.4582",
    "..7......5...43.9..4.6..5..97...5.3...2...7...3.2...61..1..2.5..5.43...6......2..",
    "..41.92...7..6....2....4.7..4..2.63.6.......1.31.4..8..8.5....6....3..4...64.87..",
    "6.7..5...2.51...9..4....2.....51.4.3...8.9...5.2.74.....1....2..2...15.6...7..3.9",
    "..7..15......4..2....327....7.....864.6.3.7.918.....3....216....9..8......47..6..",
    "24.18....1...3...6..5.......6...1..8.9.5.4.7.7..8...2.......5..8...5...2....12.94",
    "....27.....7..35.649.....2.1...48.3...........3.26...4.5.....892.19..7.....68....",
    "78.24.3...49..1...3....5....5......4.3.1.8.9.9......7....8....6...6..95...6.27.38",
    "....9.6..89..4...3.4...3..513..68.2...........2.93..763..1...8.9...2..37..4.8....",
    "13...5.2.8...2.1....6...8.....54...7.4..1..5.5...92.....4...6....3.6...1.5.9...43",
    "..78...2..4...13...21.6.....73...21.2.......8.18...63.....5.18...62...7..5...34..",
    "9....83....832..6......475..4.....1.2...9...7.1.....9..936......7..138....24....6",
    "6.....7.54.9..5.1..2.6......86..4......5.1......3..16......3.4..4.2..9.65.2.....1",
    "5.6.....312..435...4.5.........81.....23.96.....26.........2.1...943..653.....2.9",
];

fn serialize_steps(steps: &[SolvingStep]) -> String {
    let mut out = String::new();
    for step in steps {
        out.push_str(&format!("{:?} p", step.technique));
        for p in &step.placements {
            out.push_str(&format!(" {}={}", p.index, p.value));
        }
        out.push_str(" e");
        for e in &step.eliminations {
            out.push_str(&format!(" {}={}", e.index, e.value));
        }
        out.push_str(" c");
        for c in &step.cause {
            if c.role == 0 {
                out.push_str(&format!(" {}={:?}", c.index, c.candidates));
            } else {
                out.push_str(&format!(" {}:{}={:?}", c.index, c.role, c.candidates));
            }
        }
        out.push('\n');
    }
    out
}

#[test]
fn test_every_golden_cause_cell_has_role_zero() {
    for puzzle in GOLDEN_PUZZLES {
        let (steps, _) = logical_solver::solve_with_steps(&puzzle.parse().unwrap());
        assert!(
            steps
                .iter()
                .filter(|s| !matches!(
                    s.technique,
                    Technique::SimpleColouring
                        | Technique::XChain
                        | Technique::XyChain
                        | Technique::AlsXz
                ))
                .flat_map(|s| &s.cause)
                .all(|c| c.role == 0)
        );
        for step in steps.iter().filter(|s| s.technique == Technique::AlsXz) {
            assert!(
                step.cause.iter().all(|c| (1..=3).contains(&c.role)),
                "{puzzle} {step:?}"
            );
        }
    }
}

#[test]
fn test_a_nonzero_role_shows_in_the_dump() {
    let cause = |role| CauseCell {
        index: 5,
        role,
        candidates: vec![1, 2],
    };
    let step = SolvingStep {
        technique: Technique::NakedSingle,
        placements: vec![],
        eliminations: vec![],
        cause: vec![cause(0), cause(3)],
    };
    assert!(serialize_steps(&[step]).ends_with(" c 5=[1, 2] 5:3=[1, 2]\n"));
}

fn golden_dump() -> String {
    GOLDEN_PUZZLES
        .iter()
        .map(|puzzle| {
            let (steps, _) = logical_solver::solve_with_steps(&puzzle.parse().unwrap());
            format!("PUZZLE {puzzle}\n{}", serialize_steps(&steps))
        })
        .collect()
}

// Recorded before the peer and subset helpers were shared, so any drift in steps shows here.
#[test]
fn test_full_step_list_matches_golden() {
    let actual = golden_dump();
    if std::env::var_os("WASUDOKU_GOLDEN_WRITE").is_some() {
        std::fs::write("tests/golden/logical_steps.txt", &actual).unwrap();
    }
    assert_eq!(actual, include_str!("golden/logical_steps.txt"));
}

/// The golden puzzles with one solution, plus seeded ones of every difficulty.
fn unique_puzzles() -> Vec<Board> {
    let mut puzzles: Vec<Board> = GOLDEN_PUZZLES
        .iter()
        .map(|p| p.parse().unwrap())
        .filter(|board| solver::count_solutions(board) == 1)
        .collect();
    assert!(puzzles.len() >= 8, "Most golden puzzles should be unique.");
    for seed in 0..4 {
        for difficulty in [
            Difficulty::Easy,
            Difficulty::Medium,
            Difficulty::Hard,
            Difficulty::Expert,
            Difficulty::Extreme,
        ] {
            puzzles.push(generate::generate_with_seed(difficulty, seed).0);
        }
    }
    puzzles
}

#[test]
fn test_grade_counts_the_steps_solve_with_steps_takes() {
    for puzzle in unique_puzzles() {
        let (steps, solved_board) = logical_solver::solve_with_steps(&puzzle);
        let full = analyze_difficulty(&steps);
        let solved = !solved_board.cells.contains(&0);

        assert_eq!(
            logical_solver::grade(&puzzle, TechniqueLevel::Master),
            (analyze_difficulty(&steps), solved),
            "Uncapped grade differs on {puzzle}"
        );
        for ceiling in [
            TechniqueLevel::Basic,
            TechniqueLevel::Intermediate,
            TechniqueLevel::Advanced,
        ] {
            let (stats, capped_solved) = logical_solver::grade(&puzzle, ceiling);
            if capped_solved {
                assert!(
                    solved && full.max_level <= ceiling,
                    "{puzzle} at {ceiling:?}"
                );
                assert_eq!(stats, full, "{puzzle} at {ceiling:?}");
            } else {
                assert!(
                    !solved || full.max_level > ceiling,
                    "{puzzle} at {ceiling:?}"
                );
            }
        }
    }
}

#[test]
fn test_grade_stops_at_a_jellyfish_above_the_ceiling() {
    // The fish finder runs with the Advanced ones but can report a Master level Jellyfish
    let puzzle: Board =
        "4..2....9..16...7..8.4....17.4....9.....4.....9....7.65....3.2..2...61..9....4..7"
            .parse()
            .unwrap();
    let (steps, _) = logical_solver::solve_with_steps(&puzzle);
    let first_master = steps
        .iter()
        .position(|s| s.technique.level() == TechniqueLevel::Master)
        .unwrap();
    assert_eq!(steps[first_master].technique, Technique::Jellyfish);

    let (stats, solved) = logical_solver::grade(&puzzle, TechniqueLevel::Advanced);
    assert!(!solved);
    assert_eq!(stats, analyze_difficulty(&steps[..first_master]));
}

#[test]
fn test_grade_fails_when_one_cell_is_the_only_home_of_two_digits() {
    // The top left cell is the only place left for both 1 and 2 in the top row
    let puzzle: Board =
        "............1..2......2..1..12.........................21........................"
            .parse()
            .unwrap();
    let (_, solved) = logical_solver::grade(&puzzle, TechniqueLevel::Master);
    assert!(!solved);
}

const XY_CHAIN_FOUR: &str =
    "5286...4913649..257942.563....1..2....78263....25.9.6.24.3..9768.97.2413.7.9.4582";
const XY_CHAIN_FOUR_ALTERNATE: &str =
    "2....5.9..8.49...7.9........7....9.....123.....6....2........6.8...14.7..5.7....3";
const XY_CHAIN_SEVEN: &str =
    "...1.7.......2.93..26...1...8......5..56938..7......9...4...61..13.6.......8.9...";
const XY_CHAIN_NINE: &str =
    "1...3......62...5......943....62.7.37.......46.4.97....125......4...26......4...5";

/// The first XY-Chain step a puzzle's logical solve takes through exactly these cells.
fn xy_chain_through(puzzle: &str, cells: &[usize]) -> SolvingStep {
    let (steps, _) = logical_solver::solve_with_steps(&puzzle.parse().unwrap());
    steps
        .into_iter()
        .find(|s| {
            s.technique == Technique::XyChain
                && s.cause.iter().map(|c| c.index).eq(cells.iter().copied())
        })
        .unwrap_or_else(|| panic!("no XY-Chain through {cells:?} in {puzzle}"))
}

fn struck(step: &SolvingStep) -> Vec<(usize, u8)> {
    step.eliminations
        .iter()
        .map(|e| (e.index, e.value))
        .collect()
}

#[test]
fn test_xy_chain_of_four_cells() {
    let step = xy_chain_through(XY_CHAIN_FOUR, &[29, 45, 36, 43]);
    assert_eq!(struck(&step), [(34, 5), (37, 5)]);
    let digits: Vec<Vec<u8>> = step.cause.iter().map(|c| c.candidates.clone()).collect();
    assert_eq!(digits, [vec![3, 5], vec![3, 4], vec![4, 9], vec![5, 9]]);
    let roles: Vec<u8> = step.cause.iter().map(|c| c.role).collect();
    assert_eq!(roles, [1, 2, 1, 2]);
}

#[test]
fn test_xy_chain_striking_two_cells() {
    let step = xy_chain_through(XY_CHAIN_FOUR_ALTERNATE, &[4, 23, 14, 32]);
    assert_eq!(struck(&step), [(31, 8), (49, 8)]);
}

#[test]
fn test_xy_chain_of_seven_cells() {
    let step = xy_chain_through(XY_CHAIN_SEVEN, &[12, 10, 11, 47, 36, 44, 26]);
    assert_eq!(struck(&step), [(22, 4), (23, 4)]);
    let roles: Vec<u8> = step.cause.iter().map(|c| c.role).collect();
    assert_eq!(roles, [1, 2, 1, 2, 1, 2, 1]);
}

#[test]
fn test_xy_chain_of_nine_cells() {
    let step = xy_chain_through(XY_CHAIN_NINE, &[15, 26, 22, 19, 21, 39, 75, 72, 54]);
    assert_eq!(struck(&step), [(60, 9)]);
}

/// Panics unless `step` is a chain of bivalue cells that ends in the struck digit on both sides.
fn assert_valid_xy_chain(step: &SolvingStep, puzzle: &Board) {
    let cause = &step.cause;
    assert!((4..=10).contains(&cause.len()), "{} cells", cause.len());
    let z = step.eliminations[0].value;
    assert!(step.eliminations.iter().all(|e| e.value == z));
    let mut exit = z;
    for (position, cell) in cause.iter().enumerate() {
        assert_eq!(cell.role, 1 + (position % 2) as u8);
        assert_eq!(cell.candidates.len(), 2, "{puzzle}");
        if position == 0 {
            assert!(cell.candidates.contains(&z), "{puzzle}");
        } else {
            assert!(PEER_MASKS[cause[position - 1].index] & (1 << cell.index) != 0);
            assert!(cell.candidates.contains(&exit), "{puzzle}");
        }
        exit = *cell.candidates.iter().find(|&&d| d != exit).unwrap();
    }
    assert_eq!(exit, z, "{puzzle}");
    let (first, last) = (cause[0].index, cause[cause.len() - 1].index);
    for e in &step.eliminations {
        assert!(PEER_MASKS[first] & PEER_MASKS[last] & (1 << e.index) != 0);
    }
}

#[test]
fn test_xy_chain_never_strikes_the_solution() {
    let mut chains = 0;
    for difficulty in [Difficulty::Expert, Difficulty::Extreme] {
        for seed in 0..40 {
            let (puzzle, solution) = generate::generate_with_seed(difficulty, seed);
            for step in xy_chain_steps(&puzzle, &solution) {
                assert_valid_xy_chain(&step, &puzzle);
                chains += 1;
            }
        }
    }
    assert!(chains >= 50, "only {chains} chains came up");
}

fn xy_chain_steps(puzzle: &Board, solution: &Board) -> Vec<SolvingStep> {
    let (steps, _) = logical_solver::solve_with_steps(puzzle);
    for step in &steps {
        for e in &step.eliminations {
            assert_ne!(
                solution.cells[e.index], e.value,
                "{:?} struck the solution digit in {puzzle}",
                step.technique
            );
        }
    }
    steps
        .into_iter()
        .filter(|s| s.technique == Technique::XyChain)
        .collect()
}

fn bare_board(bivalue: &[(usize, &[u8])]) -> LogicalBoard {
    let mut board = LogicalBoard {
        cells: [0; 81],
        candidates: [0; 81],
    };
    for &(index, digits) in bivalue {
        board.candidates[index] = digits.iter().fold(0, |m, d| m | 1 << (d - 1));
    }
    board
}

#[test]
fn test_xy_chain_needs_four_bivalue_cells() {
    let board = bare_board(&[(0, &[1, 2]), (1, &[2, 3]), (9, &[1, 3])]);
    assert!(logical_solver::wings::find_xy_chain(&board).is_none());
}

#[test]
fn test_xy_chain_leaves_an_xy_wing_to_its_own_finder() {
    let board = bare_board(&[(0, &[1, 2]), (1, &[2, 3]), (9, &[1, 3]), (80, &[4, 5])]);
    assert!(logical_solver::wings::find_xy_chain(&board).is_none());
}

#[test]
fn test_xy_chain_over_one_pair_is_a_remote_pair() {
    let pair: &[u8] = &[1, 2];
    let mut cells: Vec<(usize, &[u8])> = [0, 3, 30, 33].iter().map(|&i| (i, pair)).collect();
    cells.extend([(6, &[1, 2, 5][..]), (27, &[1, 2, 5][..])]);
    let step = logical_solver::wings::find_xy_chain(&bare_board(&cells)).unwrap();
    assert_eq!(
        step.cause.iter().map(|c| c.index).collect::<Vec<_>>(),
        [0, 3, 30, 33]
    );
    assert_eq!(struck(&step), [(6, 1), (27, 1)]);
}

/// An empty board whose only candidates are `digit` in the `(row, column)` cells.
fn board_with(digit: u8, cells: &[(usize, usize)], transpose: bool) -> LogicalBoard {
    let mut board = LogicalBoard {
        cells: [0; 81],
        candidates: [0; 81],
    };
    for &(row, col) in cells {
        let (row, col) = if transpose { (col, row) } else { (row, col) };
        board.candidates[row * 9 + col] |= 1 << (digit - 1);
    }
    board
}

/// The eliminated cells of a finned fish step, as sorted `(row, column)` pairs of the untransposed board.
fn struck_cells(step: &SolvingStep, transpose: bool) -> Vec<(usize, usize)> {
    let mut cells: Vec<(usize, usize)> = step
        .eliminations
        .iter()
        .map(|e| (e.index / 9, e.index % 9))
        .map(|(r, c)| if transpose { (c, r) } else { (r, c) })
        .collect();
    cells.sort_unstable();
    cells
}

/// Fills column 1 so that it is no base line, which leaves each board below one orientation to read.
const CROWD: [(usize, usize); 3] = [(3, 1), (6, 1), (7, 1)];

/// The cells of box 0 the finned patterns below strike.
const BOX_STRIKES: [(usize, usize); 2] = [(1, 1), (2, 1)];

#[test]
fn test_finned_x_wing_strikes_only_the_fin_box() {
    for transpose in [false, true] {
        let cells = [
            (0, 1),
            (0, 2),
            (0, 6),
            (5, 1),
            (5, 6),
            (1, 1),
            (2, 1),
            (8, 1),
            (3, 6),
        ];
        let board = board_with(1, &cells, transpose);
        let step = logical_solver::fish::find_finned_fish(&board).expect("a Finned X-Wing");
        assert_eq!(step.technique, Technique::FinnedXWing);
        assert_eq!(struck_cells(&step, transpose), BOX_STRIKES);
        assert!(step.eliminations.iter().all(|e| e.value == 1));
        let fin = if transpose { 18 } else { 2 };
        assert_eq!(step.cause.len(), 5);
        assert_eq!(step.cause[4].index, fin);
        assert!(step.cause.iter().all(|c| c.candidates == vec![1]));
    }
}

#[test]
fn test_sashimi_x_wing_has_a_row_with_one_corner() {
    let cells = [(0, 1), (0, 2), (5, 1), (5, 6), (1, 1), (2, 1)];
    let board = board_with(1, &cells, false);
    let step = logical_solver::fish::find_finned_fish(&board).expect("a Sashimi X-Wing");
    assert_eq!(step.technique, Technique::SashimiXWing);
    assert_eq!(struck_cells(&step, false), BOX_STRIKES);
}

#[test]
fn test_finned_swordfish_strikes_only_the_fin_box() {
    for transpose in [false, true] {
        let cells = [
            (0, 1),
            (0, 2),
            (0, 5),
            (4, 1),
            (4, 5),
            (4, 7),
            (8, 5),
            (8, 7),
            (1, 1),
            (2, 1),
        ];
        let board = board_with(1, &[&cells[..], &CROWD[..]].concat(), transpose);
        let step = logical_solver::fish::find_finned_fish(&board).expect("a Finned Swordfish");
        assert_eq!(step.technique, Technique::FinnedSwordfish);
        assert_eq!(struck_cells(&step, transpose), BOX_STRIKES);
        assert_eq!(step.cause.len(), 8);
    }
}

#[test]
fn test_sashimi_swordfish_has_a_row_with_one_corner() {
    let cells = [
        (0, 1),
        (0, 2),
        (4, 1),
        (4, 5),
        (4, 7),
        (8, 5),
        (8, 7),
        (1, 1),
        (2, 1),
    ];
    let board = board_with(1, &[&cells[..], &CROWD[..]].concat(), false);
    let step = logical_solver::fish::find_finned_fish(&board).expect("a Sashimi Swordfish");
    assert_eq!(step.technique, Technique::SashimiSwordfish);
    assert_eq!(struck_cells(&step, false), BOX_STRIKES);
}

#[test]
fn test_finned_fish_needs_a_candidate_to_strike() {
    let cells = [(0, 1), (0, 2), (0, 6), (5, 1), (5, 6)];
    let board = board_with(1, &cells, false);
    assert!(logical_solver::fish::find_finned_fish(&board).is_none());
}

#[test]
fn test_finned_fish_rejects_fins_in_two_boxes() {
    let cells = [
        (0, 1),
        (0, 2),
        (0, 6),
        (5, 1),
        (5, 6),
        (5, 7),
        (1, 1),
        (2, 1),
    ];
    let board = board_with(1, &[&cells[..], &CROWD[..]].concat(), false);
    assert!(logical_solver::fish::find_finned_fish(&board).is_none());
}

#[test]
fn test_finned_fish_needs_every_base_line_to_meet_the_cover() {
    // Only the cover {0, 3} strikes (2, 0), and row 1 has no cell in it
    let cells = [(0, 0), (0, 3), (1, 1), (1, 2), (2, 0)];
    let board = board_with(1, &cells, false);
    assert!(logical_solver::fish::find_finned_fish(&board).is_none());
}

#[test]
fn test_finned_fish_skips_a_plain_fish_and_a_pattern_too_wide() {
    let plain = board_with(1, &[(0, 1), (0, 6), (5, 1), (5, 6), (1, 1)], false);
    assert!(logical_solver::fish::find_finned_fish(&plain).is_none());

    let wide: Vec<(usize, usize)> = (0..5)
        .map(|c| (0, c))
        .chain((4..9).map(|c| (1, c)))
        .collect();
    assert!(logical_solver::fish::find_finned_fish(&board_with(1, &wide, false)).is_none());

    assert!(logical_solver::fish::find_finned_fish(&board_with(1, &[], false)).is_none());
}

#[test]
fn test_a_smaller_fish_wins_over_a_lower_digit() {
    // Digit 1 holds a Jellyfish on rows 0 to 3 and digit 5 an X-Wing on rows 0 and 1
    let block: Vec<(usize, usize)> = (0..4).flat_map(|r| (0..4).map(move |c| (r, c))).collect();
    let mut board = board_with(1, &block, false);
    board.candidates[4 * 9] |= 1;
    for (row, col) in [(0, 0), (0, 1), (1, 0), (1, 1), (2, 0)] {
        board.candidates[row * 9 + col] |= 1 << 4;
    }
    let step = logical_solver::fish::find_fish_techniques(&board).unwrap();
    assert_eq!(step.technique, Technique::XWing);
    assert_eq!(
        step.eliminations,
        [Elimination {
            index: 18,
            value: 5
        }]
    );

    board.candidates[2 * 9] &= !(1 << 4);
    let step = logical_solver::fish::find_fish_techniques(&board).unwrap();
    assert_eq!(step.technique, Technique::Jellyfish);
}

#[test]
fn test_finned_fish_techniques_have_the_expected_levels() {
    assert_eq!(Technique::FinnedXWing.level(), TechniqueLevel::Advanced);
    for technique in [
        Technique::SashimiXWing,
        Technique::FinnedSwordfish,
        Technique::SashimiSwordfish,
    ] {
        assert_eq!(technique.level(), TechniqueLevel::Master);
    }
}

#[test]
fn test_finned_fish_are_found_on_real_puzzles() {
    let expected = [
        (
            ".613.5.8.3.5.8.26..8..6.3.561254....8....615.5..9.....12..5...893....5..75...2.4.",
            Technique::FinnedXWing,
        ),
        (
            "....9.6..89..4...3.4...3..513..68.2...........2.93..763..1...8.9...2..37..4.8....",
            Technique::SashimiXWing,
        ),
    ];
    for (puzzle, technique) in expected {
        let (steps, _) = logical_solver::solve_with_steps(&puzzle.parse().unwrap());
        assert!(
            steps.iter().any(|s| s.technique == technique),
            "{technique:?}"
        );
    }
}

/// A fish that strikes a digit the unique solution holds is a wrong deduction, so none may exist.
#[test]
fn test_no_step_strikes_a_digit_of_the_solution() {
    let mut puzzles: Vec<(Board, Board)> = GOLDEN_PUZZLES
        .iter()
        .map(|p| p.parse::<Board>().unwrap())
        .filter_map(|puzzle| solver::unique_solution(&puzzle).map(|solution| (puzzle, solution)))
        .collect();
    for seed in 0..120 {
        puzzles.push(generate::generate_with_seed(Difficulty::Extreme, seed));
    }
    for seed in 0..6 {
        puzzles.push(generate::generate_with_seed(Difficulty::Hard, seed));
    }
    let mut seen = [0usize; Technique::ALL.len()];
    for (puzzle, solution) in &puzzles {
        let (steps, _) = logical_solver::solve_with_steps(puzzle);
        for step in &steps {
            seen[step.technique as usize] += 1;
            for placement in &step.placements {
                assert_eq!(solution.cells[placement.index], placement.value, "{puzzle}");
            }
            for elimination in &step.eliminations {
                assert_ne!(
                    solution.cells[elimination.index], elimination.value,
                    "{:?} on {puzzle}",
                    step.technique
                );
            }
        }
    }
    for technique in [
        Technique::FinnedXWing,
        Technique::SashimiXWing,
        Technique::FinnedSwordfish,
        Technique::SashimiSwordfish,
    ] {
        assert!(seen[technique as usize] > 0, "{technique:?} never appeared");
    }
}
