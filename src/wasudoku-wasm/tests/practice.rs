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

use std::fs;
use std::ops::Range;
use std::sync::Mutex;
use std::thread;
use wasudoku_wasm::generate::{self, Difficulty};
use wasudoku_wasm::logical_solver::{self, TechniqueLevel};
use wasudoku_wasm::practice;
use wasudoku_wasm::types::Technique;

const TABLE: &str = "practice.txt";

/// Seeds kept per technique, and the most seeds scanned at one difficulty before giving up on a rare one.
const WANTED: usize = 250;
const SCAN_LIMIT: u64 = 400_000;
const THREADS: u64 = 4;
const BLOCK: u64 = 2048;

/// The difficulty whose puzzles hold a technique, the level the solver counts it at.
fn difficulty_of(technique: Technique) -> Difficulty {
    match technique.level() {
        TechniqueLevel::None | TechniqueLevel::Basic => Difficulty::Easy,
        TechniqueLevel::Intermediate => Difficulty::Medium,
        TechniqueLevel::Advanced => Difficulty::Hard,
        TechniqueLevel::Master => Difficulty::Expert,
    }
}

fn uses(difficulty: Difficulty, seed: u64, technique: Technique) -> bool {
    let (puzzle, _) = generate::generate_with_seed(difficulty, seed);
    let (steps, _) = logical_solver::solve_with_steps(&puzzle);
    steps.iter().any(|step| step.technique == technique)
}

/// The seeds of one block that give a puzzle using each of `techniques`, split across threads.
fn scan_block(
    difficulty: Difficulty,
    techniques: &[Technique],
    block: Range<u64>,
) -> Vec<Vec<u64>> {
    let found = Mutex::new(vec![Vec::new(); techniques.len()]);
    thread::scope(|scope| {
        for start in 0..THREADS {
            let found = &found;
            let block = block.clone();
            scope.spawn(move || {
                for seed in block.start + start..block.end {
                    if (seed - block.start) % THREADS != start {
                        continue;
                    }
                    let (puzzle, _) = generate::generate_with_seed(difficulty, seed);
                    let (steps, _) = logical_solver::solve_with_steps(&puzzle);
                    let mut found = found.lock().unwrap();
                    for (list, &technique) in found.iter_mut().zip(techniques) {
                        if steps.iter().any(|step| step.technique == technique) {
                            list.push(seed);
                        }
                    }
                }
            });
        }
    });
    found.into_inner().unwrap()
}

/// The first `WANTED` seeds of a difficulty whose puzzle uses each of `techniques`, scanned a block at a time.
fn scan(difficulty: Difficulty, techniques: &[Technique]) -> Vec<Vec<u64>> {
    let mut found = vec![Vec::new(); techniques.len()];
    for lo in (0..SCAN_LIMIT).step_by(BLOCK as usize) {
        let block = scan_block(difficulty, techniques, lo..lo + BLOCK);
        for (all, mut more) in found.iter_mut().zip(block) {
            more.sort_unstable();
            all.extend(more);
        }
        if found.iter().all(|all| all.len() >= WANTED) {
            break;
        }
    }
    found
}

// Run with `cargo test --release --test practice -- --ignored --nocapture` after a change to the generator or the solver.
#[test]
#[ignore]
fn write_practice_table() {
    let mut lines = vec![String::new(); Technique::ALL.len()];
    for difficulty in Difficulty::ALL {
        let group: Vec<Technique> = Technique::ALL
            .into_iter()
            .filter(|&t| difficulty_of(t) == difficulty)
            .collect();
        if group.is_empty() {
            continue;
        }
        for (technique, seeds) in group.iter().zip(scan(difficulty, &group)) {
            // Every thread stops once all are full, so the smallest seeds are the complete ones
            let kept: Vec<String> = seeds.iter().take(WANTED).map(u64::to_string).collect();
            println!("{technique:?} {difficulty:?} {}", kept.len());
            lines[*technique as usize] = format!(
                "{} {} {}\n",
                *technique as u8,
                difficulty as u8,
                kept.join(" ")
            );
        }
    }
    let table = lines.concat();
    println!("checksum {:#x}", checksum(&table));
    fs::write(TABLE, table).unwrap();
}

#[test]
fn test_every_technique_has_seeds_in_ascending_order() {
    for technique in Technique::ALL {
        let (difficulty, seeds) = practice::entry(technique);
        assert_eq!(difficulty, difficulty_of(technique), "{technique:?}");
        assert!(seeds.len() >= 20, "{technique:?} has {}", seeds.len());
        assert!(seeds.windows(2).all(|w| w[0] < w[1]), "{technique:?}");
    }
}

#[test]
fn test_seeds_give_puzzles_that_use_their_technique() {
    for technique in Technique::ALL {
        let (difficulty, seeds) = practice::entry(technique);
        for seed in [seeds[0], seeds[seeds.len() / 2], seeds[seeds.len() - 1]] {
            assert!(uses(difficulty, seed, technique), "{technique:?} {seed}");
        }
    }
}

#[test]
fn test_puzzle_wraps_past_the_last_seed() {
    let (difficulty, seeds) = practice::entry(Technique::XWing);
    let first = practice::puzzle(Technique::XWing, 0);
    assert_eq!(first.difficulty, difficulty);
    let wrapped = practice::puzzle(Technique::XWing, seeds.len());
    assert_eq!(first.puzzle.cells, wrapped.puzzle.cells);
    let next = practice::puzzle(Technique::XWing, 1);
    assert_ne!(first.puzzle.cells, next.puzzle.cells);
}

/// FNV-1a of the table, which `test_table_is_pinned` holds to the value the writer printed.
fn checksum(text: &str) -> u64 {
    text.bytes().fold(0xcbf2_9ce4_8422_2325u64, |h, b| {
        (h ^ u64::from(b)).wrapping_mul(0x100_0000_01b3)
    })
}

const PINNED: u64 = 0xd303a06dbf46ebe1;

#[test]
fn test_table_is_pinned() {
    let table = fs::read_to_string(TABLE).unwrap();
    assert_eq!(
        checksum(&table),
        PINNED,
        "the table changed, so rerun the ignored writer and pin the checksum it prints"
    );
}
