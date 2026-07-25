/**
 * Ramp engine: materialize a block's generated weeks from the Week-1 template
 * plus each exercise's per-week overrides. Pure functions, deterministic.
 */

import {
  Block,
  Day,
  Exercise,
  Intensity,
  IntensityMode,
  SetPrescription,
  WeekOverride,
  clampIntensityValue,
  round1,
} from './models';

/**
 * A materialized (resolved) exercise for a specific week. Derived from
 * `Exercise` so a new field is carried into generated weeks automatically —
 * only the inputs to resolution (`ramp`, `category`) are dropped.
 */
export type GeneratedExercise = Omit<Exercise, 'ramp' | 'category'>;

export type GeneratedDay = Omit<Day, 'exercises'> & { exercises: GeneratedExercise[] };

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

  const reps = override.reps;
  if (reps != null) {
    sets = sets.map((s) => ({ ...s, reps }));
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

/**
 * The intensity in force for a given week — the cheap path when only the
 * prescribed value is needed, without materializing (and cloning) every set.
 */
export function resolveIntensity(exercise: Exercise, weekIndex: number): Intensity | undefined {
  return exercise.ramp[weekIndex]?.intensity ?? exercise.sets[0]?.intensity;
}

/** One week of a linear auto-fill: the value to write, and whether it hit the cap. */
export interface RampValue {
  value: number;
  capped: boolean;
}

/**
 * The values a linear auto-fill produces for weeks 0..weeks-1, post-rounding and
 * post-cap. Shared by the store (which writes them) and the editor's preview
 * (which shows them), so the two can't disagree.
 */
export function linearRampValues(
  base: number,
  step: number,
  weeks: number,
  mode: IntensityMode,
): RampValue[] {
  return Array.from({ length: Math.max(0, weeks) }, (_, w) => {
    const raw = round1(base + step * w);
    const value = clampIntensityValue(mode, raw);
    return { value, capped: value !== raw };
  });
}

/**
 * Everything an exercise carries into a generated week. `ramp` and `category`
 * are inputs to resolution, so they're dropped; taking the rest by spread means
 * a new `Exercise` field shows up in generated weeks without touching this.
 */
function carriedFields({ ramp, category, ...rest }: Exercise): GeneratedExercise {
  return rest;
}

/** Generate a single materialized week (0-based) for a block. */
export function generateWeek(block: Block, weekIndex: number): GeneratedDay[] {
  return block.templateWeek.map((day: Day) => ({
    ...day,
    exercises: day.exercises.map((ex) => ({
      ...carriedFields(ex),
      sets: resolveSets(ex, weekIndex),
    })),
  }));
}

/** Generate all `block.weeks` materialized weeks, ordered week 1..X. */
export function expandBlock(block: Block): GeneratedDay[][] {
  return Array.from({ length: block.weeks }, (_, w) => generateWeek(block, w));
}
