/**
 * Bar-weight resolution. Turns a set's intensity into kg on the bar, including
 * the top-set-relative modes which need the day's context:
 *   - topset       → % of the day's top-set weight (same lift)
 *   - topset_e1rm  → % of the e1RM estimated from that top set
 *
 * One top set per lift per day; back-offs reference the top set of their lift.
 */

import { MainLift, SetPrescription } from './models';
import { GeneratedDay, GeneratedExercise } from './ramp';
import { epley1RM, rpePct } from './rpe';

export interface DayRefs {
  topWeight: Partial<Record<MainLift, number>>; // resolved top-set weight per lift
  e1rm: Partial<Record<MainLift, number>>; // estimated e1RM per lift
}

/** Bar weight (kg) for a non-relative set, or null if not derivable. */
export function barLoadKg(set: SetPrescription, oneRepMax?: number): number | null {
  const { mode, value } = set.intensity;
  switch (mode) {
    case 'absolute':
      return value;
    case 'percent':
      return oneRepMax == null ? null : (value / 100) * oneRepMax;
    case 'rpe': {
      if (oneRepMax == null) return null;
      const pct = rpePct(value, set.reps);
      return pct == null ? null : pct * oneRepMax;
    }
    default:
      return null; // topset modes need day context — see resolveLoadKg
  }
}

/** e1RM implied by a resolved top set, or null. */
function topSetE1rm(set: SetPrescription, oneRepMax?: number): number | null {
  const { mode, value } = set.intensity;
  switch (mode) {
    case 'rpe':
      // weight = pct·1RM ⇒ e1RM = weight/pct = 1RM (at plan time, with a 1RM)
      return oneRepMax ?? null;
    case 'percent':
      return oneRepMax ?? null;
    case 'absolute':
      return epley1RM(value, set.reps);
    default:
      return null;
  }
}

/** Build per-lift top-set weight & e1RM references for a generated day. */
export function computeDayRefs(day: GeneratedDay): DayRefs {
  const refs: DayRefs = { topWeight: {}, e1rm: {} };
  for (const ex of day.exercises) {
    if (!ex.isTopSet || !ex.lift) continue;
    const top = ex.sets[0];
    if (!top) continue;
    const w = barLoadKg(top, ex.oneRepMax);
    if (w != null) refs.topWeight[ex.lift] = w;
    const e = topSetE1rm(top, ex.oneRepMax);
    if (e != null) refs.e1rm[ex.lift] = e;
  }
  return refs;
}

/** Resolve bar weight (kg) for any set, including top-set-relative modes. */
export function resolveLoadKg(
  set: SetPrescription,
  ex: GeneratedExercise,
  refs: DayRefs,
): number | null {
  const { mode, value } = set.intensity;
  if (mode === 'topset') {
    const base = ex.lift ? refs.topWeight[ex.lift] : undefined;
    return base == null ? null : (value / 100) * base;
  }
  if (mode === 'topset_e1rm') {
    const base = ex.lift ? refs.e1rm[ex.lift] : undefined;
    return base == null ? null : (value / 100) * base;
  }
  return barLoadKg(set, ex.oneRepMax);
}

/** Bar weight (kg, rounded) for an exercise's first set — what the UI shows. */
export function firstSetLoadKg(ex: GeneratedExercise, refs: DayRefs): number | null {
  const first = ex.sets[0];
  if (!first) return null;
  const kg = resolveLoadKg(first, ex, refs);
  return kg == null ? null : Math.round(kg);
}

/** Sets and tonnage for one exercise. Shaped to roll straight up into metrics. */
export interface ExerciseTonnage {
  totalSets: number;
  tonnage: number;
  tonnageComplete: boolean; // false if ANY set had no derivable load
  hasLoad: boolean; // true if AT LEAST ONE set had a derivable load
}

/**
 * Tonnage for a single exercise. The one place the "reps × kg, and a set with no
 * derivable load makes the total incomplete" rule lives.
 */
export function exerciseTonnage(ex: GeneratedExercise, refs: DayRefs): ExerciseTonnage {
  let tonnage = 0;
  let tonnageComplete = true;
  let hasLoad = false;
  for (const set of ex.sets) {
    const load = resolveLoadKg(set, ex, refs);
    if (load == null) {
      tonnageComplete = false;
    } else {
      tonnage += set.reps * load;
      hasLoad = true;
    }
  }
  return { totalSets: ex.sets.length, tonnage, tonnageComplete, hasLoad };
}
