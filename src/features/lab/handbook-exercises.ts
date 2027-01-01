import { bankExercises } from "./handbook-bank.ts"
import { qaExercises } from "./handbook-qa.ts"
import { toolingExercises } from "./handbook-tooling.ts"
import type { Exercise } from "./handbook-types.ts"
export type { Exercise, Bilingual } from "./handbook-types.ts"

export const exercises: Exercise[] = [
  ...bankExercises,
  ...qaExercises,
  ...toolingExercises,
]
