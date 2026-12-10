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

use crate::api::{self, Generated};
use crate::generate::Difficulty;
use crate::types::Technique;

/// One line per technique in wire order, holding its wire code, the difficulty code of its puzzles and their seeds.
const TABLE: &str = include_str!("../practice.txt");

/// The difficulty and the seeds of the puzzles whose logical solve uses `technique`.
pub fn entry(technique: Technique) -> (Difficulty, Vec<u64>) {
    let line = TABLE.lines().nth(technique as usize).unwrap();
    let mut fields = line.split(' ').skip(1);
    let level = fields.next().unwrap().parse().unwrap();
    let seeds = fields.map(|seed| seed.parse().unwrap()).collect();
    (Difficulty::from_code(level).unwrap(), seeds)
}

/// The `index`th practice puzzle of `technique`, wrapping past the last one.
pub fn puzzle(technique: Technique, index: usize) -> Generated {
    let (difficulty, seeds) = entry(technique);
    api::generate(difficulty, seeds[index % seeds.len()])
}
