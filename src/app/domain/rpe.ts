/**
 * RTS-style RPE chart: fraction of 1RM for a given reps count and RPE.
 * Used to (a) derive a bar weight from an RPE-prescribed set given a 1RM, and
 * (b) estimate an e1RM from a top set. Reintroduced specifically for the
 * top-set / back-off feature.
 *
 * Rows = reps (1–12), columns = RPE (6–10 in 0.5 steps). Values are %1RM/100.
 */
const RPE_CHART: Record<number, Record<number, number>> = {
  1: { 10: 1.0, 9.5: 0.978, 9: 0.955, 8.5: 0.939, 8: 0.922, 7.5: 0.907, 7: 0.892, 6.5: 0.878, 6: 0.863 },
  2: { 10: 0.955, 9.5: 0.939, 9: 0.922, 8.5: 0.907, 8: 0.892, 7.5: 0.878, 7: 0.863, 6.5: 0.85, 6: 0.837 },
  3: { 10: 0.922, 9.5: 0.907, 9: 0.892, 8.5: 0.878, 8: 0.863, 7.5: 0.85, 7: 0.837, 6.5: 0.824, 6: 0.811 },
  4: { 10: 0.892, 9.5: 0.878, 9: 0.863, 8.5: 0.85, 8: 0.837, 7.5: 0.824, 7: 0.811, 6.5: 0.799, 6: 0.786 },
  5: { 10: 0.863, 9.5: 0.85, 9: 0.837, 8.5: 0.824, 8: 0.811, 7.5: 0.799, 7: 0.786, 6.5: 0.774, 6: 0.762 },
  6: { 10: 0.837, 9.5: 0.824, 9: 0.811, 8.5: 0.799, 8: 0.786, 7.5: 0.774, 7: 0.762, 6.5: 0.751, 6: 0.739 },
  7: { 10: 0.811, 9.5: 0.799, 9: 0.786, 8.5: 0.774, 8: 0.762, 7.5: 0.751, 7: 0.739, 6.5: 0.723, 6: 0.707 },
  8: { 10: 0.786, 9.5: 0.774, 9: 0.762, 8.5: 0.751, 8: 0.739, 7.5: 0.723, 7: 0.707, 6.5: 0.694, 6: 0.68 },
  9: { 10: 0.762, 9.5: 0.751, 9: 0.739, 8.5: 0.723, 8: 0.707, 7.5: 0.694, 7: 0.68, 6.5: 0.667, 6: 0.653 },
  10: { 10: 0.739, 9.5: 0.723, 9: 0.707, 8.5: 0.694, 8: 0.68, 7.5: 0.667, 7: 0.653, 6.5: 0.64, 6: 0.626 },
  11: { 10: 0.707, 9.5: 0.694, 9: 0.68, 8.5: 0.667, 8: 0.653, 7.5: 0.64, 7: 0.626, 6.5: 0.613, 6: 0.599 },
  12: { 10: 0.68, 9.5: 0.667, 9: 0.653, 8.5: 0.64, 8: 0.626, 7.5: 0.613, 7: 0.599, 6.5: 0.586, 6: 0.572 },
};

/** Fraction of 1RM for an RPE & reps, or null if out of the chart's range. */
export function rpePct(rpe: number, reps: number): number | null {
  const row = RPE_CHART[Math.round(reps)];
  if (!row) return null;
  const snapped = Math.min(10, Math.max(6, Math.round(rpe * 2) / 2));
  return row[snapped] ?? null;
}

/** Epley estimated 1RM. */
export function epley1RM(weight: number, reps: number): number {
  return weight * (1 + reps / 30);
}
