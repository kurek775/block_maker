/**
 * Metrics: plain counting stats over materialized weeks. No fatigue/stress
 * models (Stress Index & INOL were intentionally dropped — see docs/design.md).
 * Tonnage uses day-aware load resolution so top-set-relative sets count too.
 */

import { Block } from './models';
import { GeneratedDay, expandBlock } from './ramp';
import { computeDayRefs, exerciseTonnage } from './load';

export interface WeekMetrics {
  totalSets: number;
  tonnage: number; // kg moved across all sets with a known load
  tonnageComplete: boolean; // false if any set had no derivable kg load
}

export interface BlockMetrics extends WeekMetrics {
  perWeek: WeekMetrics[];
}

export interface LiftMetrics extends WeekMetrics {
  lift: string; // 'Squat' | 'Bench' | 'Deadlift' | 'Accessories'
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
      const t = exerciseTonnage(ex, refs);
      m.totalSets += t.totalSets;
      m.tonnage += t.tonnage;
      if (!t.tonnageComplete) m.tonnageComplete = false;
      byLift.set(key, m);
    }
  }
  return sortByLift([...byLift.values()]);
}

function sortByLift(parts: LiftMetrics[]): LiftMetrics[] {
  return parts.sort((a, b) => LIFT_ORDER.indexOf(a.lift) - LIFT_ORDER.indexOf(b.lift));
}

/**
 * Merge per-week breakdowns into one per-lift total. Lets a caller that already
 * has each week's breakdown get the block total without re-walking every day.
 */
export function mergeBreakdowns(breakdowns: readonly LiftMetrics[][]): LiftMetrics[] {
  const byLift = new Map<string, LiftMetrics>();
  for (const parts of breakdowns) {
    for (const p of parts) {
      const m = byLift.get(p.lift);
      if (!m) {
        byLift.set(p.lift, { ...p });
      } else {
        m.totalSets += p.totalSets;
        m.tonnage += p.tonnage;
        if (!p.tonnageComplete) m.tonnageComplete = false;
      }
    }
  }
  return sortByLift([...byLift.values()]);
}

/** Roll a set of part-totals (per lift, or per week) up into one total. */
export function totalOf(parts: readonly WeekMetrics[]): WeekMetrics {
  return {
    totalSets: parts.reduce((a, p) => a + p.totalSets, 0),
    tonnage: parts.reduce((a, p) => a + p.tonnage, 0),
    tonnageComplete: parts.every((p) => p.tonnageComplete),
  };
}

export function weekMetrics(days: GeneratedDay[]): WeekMetrics {
  return totalOf(liftBreakdown(days));
}

export function blockMetrics(block: Block): BlockMetrics {
  const perWeek = expandBlock(block).map(weekMetrics);
  return { perWeek, ...totalOf(perWeek) };
}

/**
 * Total prescribed sets in a block, counted straight off the template — no
 * week materialization, no load resolution. For at-a-glance counts (block cards)
 * where the tonnage side of {@link blockMetrics} would be thrown away.
 */
export function blockTotalSets(block: Block): number {
  let total = 0;
  for (const day of block.templateWeek) {
    for (const ex of day.exercises) {
      if (ex.sets.length === 0) continue; // an empty prescription stays empty
      for (let w = 0; w < block.weeks; w++) {
        total += ex.ramp[w]?.sets ?? ex.sets.length;
      }
    }
  }
  return total;
}
