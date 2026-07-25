/**
 * Editable ranges for a block's shape and an exercise's prescription. The store
 * clamps to these and the inputs bind to them, so a control can never offer a
 * value the store would silently reject.
 */

export interface Range {
  min: number;
  max: number;
}

export const BLOCK_WEEKS: Range = { min: 1, max: 52 };
export const TRAINING_DAYS: Range = { min: 1, max: 7 };
export const SETS: Range = { min: 1, max: 20 };
export const REPS: Range = { min: 1, max: 100 };

/** Clamp to a range, rounding to the nearest whole step. */
export function clampTo(range: Range, value: number): number {
  return Math.min(range.max, Math.max(range.min, Math.round(value)));
}
