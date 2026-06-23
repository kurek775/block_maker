/**
 * Ramp engine: materialize a block's generated weeks from the Week-1 template
 * plus each exercise's per-week overrides. Pure functions, deterministic.
 */

import { Block, Day, Exercise, MainLift, SetPrescription, WeekOverride } from './models';

/** A materialized (resolved) exercise for a specific week — no ramp/overrides. */
export interface GeneratedExercise {
  id: string;
  name: string;
  isMain: boolean;
  lift?: MainLift;
  isTopSet?: boolean;
  tempo?: string;
  oneRepMax?: number;
  sets: SetPrescription[];
}

export interface GeneratedDay {
  index: number;
  label?: string;
  exercises: GeneratedExercise[];
}

/** Deep-ish clone of a set so generated output never aliases the template. */
function cloneSet(set: SetPrescription): SetPrescription {
  return { reps: set.reps, intensity: { ...set.intensity } };
}

/** Resize a set list to `count`, repeating the last set when growing. */
function resizeSets(sets: SetPrescription[], count: number): SetPrescription[] {
  if (count <= 0 || sets.length === 0) return [];
  const out: SetPrescription[] = [];
  for (let i = 0; i < count; i++) {
    out.push(cloneSet(sets[Math.min(i, sets.length - 1)]));
  }
  return out;
}

/** Resolve one exercise's sets for a given (0-based) week index. */
export function resolveSets(exercise: Exercise, weekIndex: number): SetPrescription[] {
  const override: WeekOverride = exercise.ramp[weekIndex] ?? {};
  let sets = exercise.sets.map(cloneSet);

  if (override.reps != null) {
    sets = sets.map((s) => ({ ...s, reps: override.reps as number }));
  }
  if (override.intensity != null) {
    const intensity = override.intensity;
    sets = sets.map((s) => ({ ...s, intensity: { ...intensity } }));
  }
  if (override.sets != null) {
    sets = resizeSets(sets, override.sets);
  }
  return sets;
}

/** Generate a single materialized week (0-based) for a block. */
export function generateWeek(block: Block, weekIndex: number): GeneratedDay[] {
  return block.templateWeek.map((day: Day) => ({
    index: day.index,
    label: day.label,
    exercises: day.exercises.map((ex) => ({
      id: ex.id,
      name: ex.name,
      isMain: ex.isMain,
      lift: ex.lift,
      isTopSet: ex.isTopSet,
      tempo: ex.tempo,
      oneRepMax: ex.oneRepMax,
      sets: resolveSets(ex, weekIndex),
    })),
  }));
}

/** Generate all `block.weeks` materialized weeks, ordered week 1..X. */
export function expandBlock(block: Block): GeneratedDay[][] {
  const weeks: GeneratedDay[][] = [];
  for (let w = 0; w < block.weeks; w++) {
    weeks.push(generateWeek(block, w));
  }
  return weeks;
}
