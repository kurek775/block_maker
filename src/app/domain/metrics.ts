/**
 * Metrics: plain counting stats over materialized weeks. No fatigue/stress
 * models (Stress Index & INOL were intentionally dropped — see docs/design.md).
 * Tonnage uses day-aware load resolution so top-set-relative sets count too.
 */

import { Block } from './models';
import { GeneratedDay, expandBlock } from './ramp';
import { computeDayRefs, resolveLoadKg } from './load';

export interface WeekMetrics {
  totalSets: number;
  tonnage: number; // kg moved across all sets with a known load
  tonnageComplete: boolean; // false if any set had no derivable kg load
}

export interface BlockMetrics {
  perWeek: WeekMetrics[];
  totalSets: number;
  tonnage: number;
  tonnageComplete: boolean;
}

export interface LiftMetrics {
  lift: string; // 'Squat' | 'Bench' | 'Deadlift' | 'Accessories'
  totalSets: number;
  tonnage: number;
  tonnageComplete: boolean;
}

const LIFT_ORDER = ['Squat', 'Bench', 'Deadlift', 'Accessories'];

/** Sets & tonnage grouped by lift (accessories bucketed together). */
export function liftBreakdown(days: GeneratedDay[]): LiftMetrics[] {
  const byLift = new Map<string, LiftMetrics>();
  for (const day of days) {
    const refs = computeDayRefs(day);
    for (const ex of day.exercises) {
      const key = ex.lift ?? 'Accessories';
      const m = byLift.get(key) ?? { lift: key, totalSets: 0, tonnage: 0, tonnageComplete: true };
      m.totalSets += ex.sets.length;
      for (const set of ex.sets) {
        const load = resolveLoadKg(set, ex, refs);
        if (load == null) m.tonnageComplete = false;
        else m.tonnage += set.reps * load;
      }
      byLift.set(key, m);
    }
  }
  return [...byLift.values()].sort(
    (a, b) => LIFT_ORDER.indexOf(a.lift) - LIFT_ORDER.indexOf(b.lift),
  );
}

export function weekMetrics(days: GeneratedDay[]): WeekMetrics {
  let totalSets = 0;
  let tonnage = 0;
  let tonnageComplete = true;
  for (const day of days) {
    const refs = computeDayRefs(day);
    for (const ex of day.exercises) {
      totalSets += ex.sets.length;
      for (const set of ex.sets) {
        const load = resolveLoadKg(set, ex, refs);
        if (load == null) tonnageComplete = false;
        else tonnage += set.reps * load;
      }
    }
  }
  return { totalSets, tonnage, tonnageComplete };
}

export function blockMetrics(block: Block): BlockMetrics {
  const perWeek = expandBlock(block).map(weekMetrics);
  return {
    perWeek,
    totalSets: perWeek.reduce((a, w) => a + w.totalSets, 0),
    tonnage: perWeek.reduce((a, w) => a + w.tonnage, 0),
    tonnageComplete: perWeek.every((w) => w.tonnageComplete),
  };
}
