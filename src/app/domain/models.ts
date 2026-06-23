/**
 * Domain models for Block Maker. Pure data — no Angular, no IO.
 *
 * Hierarchy:  Project → Block → (template) Day → Exercise → SetPrescription
 * Weeks 2..X are NOT stored; they are generated from each exercise's `ramp`
 * (see ramp.ts). A "ramp entry" and a "manual edit of a generated week" are the
 * same thing: a per-week `WeekOverride` on top of the Week-1 template.
 */

export type IntensityMode =
  | 'percent' // % of 1RM
  | 'rpe' // RPE
  | 'absolute' // kg
  | 'topset' // % of the day's top-set weight (same lift)
  | 'topset_e1rm'; // % of the e1RM estimated from that top set

/** One exercise picks ONE mode; the number means %1RM, RPE, or kg accordingly. */
export interface Intensity {
  mode: IntensityMode;
  value: number;
}

export interface SetPrescription {
  reps: number;
  intensity: Intensity;
}

/**
 * Per-week delta applied to an exercise's Week-1 prescription. Absent fields
 * inherit the template. Used both for the planned ramp and for manual edits.
 */
export interface WeekOverride {
  intensity?: Intensity; // overrides intensity of every set that week
  sets?: number; // overrides the number of working sets that week
  reps?: number; // overrides reps of every set that week
  note?: string;
}

export interface Exercise {
  id: string;
  name: string; // for a main lift this is the variant (e.g. "Pause Squat")
  isMain: boolean;
  lift?: MainLift; // category (Squat/Bench/Deadlift); set only for main lifts
  isTopSet?: boolean; // the day's reference top set for its lift
  category?: string; // accessory category name; set only for accessories
  tempo?: string; // tempo code for tempo variants, e.g. "301" / "3-0-1"
  oneRepMax?: number; // kg; only needed to derive kg/tonnage for `percent` mode
  sets: SetPrescription[]; // the Week-1 prescription
  ramp: WeekOverride[]; // one entry per week; ramp[0] is usually empty (= template)
}

export interface Day {
  index: number; // 1..Y
  label?: string;
  exercises: Exercise[];
}

export interface Block {
  id: string;
  name: string;
  weeks: number; // X
  trainingDays: number; // Y (1..7)
  templateWeek: Day[];
}

export interface Project {
  id: string;
  name: string;
  blocks: Block[];
  schemaVersion: number;
}

export const SCHEMA_VERSION = 1;

/**
 * The three competition lifts — a main lift's category is always one of these.
 * The selectable lifts, variants and accessories themselves live in the JSON
 * catalog (see domain/catalog.ts).
 */
export type MainLift = 'Squat' | 'Bench' | 'Deadlift';

/** True when a variant uses a tempo prescription (reveals the tempo-code field). */
export function isTempoVariant(name: string): boolean {
  return /tempo/i.test(name);
}

/** Display name including a tempo code when present, e.g. "Tempo Squat (3-0-1)". */
export function exerciseDisplayName(ex: { name: string; tempo?: string }): string {
  return ex.tempo ? `${ex.name} (${ex.tempo})` : ex.name;
}

/**
 * The largest sensible value for an intensity mode — the ceiling for auto-fill
 * and manual edits. RPE tops out at 10; every percentage-based mode at 100%.
 * `absolute` (kg) has no inherent ceiling, so it returns `null` (uncapped).
 */
export function intensityMax(mode: IntensityMode): number | null {
  switch (mode) {
    case 'rpe':
      return 10;
    case 'percent':
    case 'topset':
    case 'topset_e1rm':
      return 100;
    case 'absolute':
      return null;
  }
}

/** Clamp an intensity value into the valid range for its mode: [0, max]. */
export function clampIntensityValue(mode: IntensityMode, value: number): number {
  const lower = Math.max(0, value);
  const max = intensityMax(mode);
  return max == null ? lower : Math.min(lower, max);
}

/** Human-readable rendering of an intensity value, e.g. "80%", "@8", "140 kg". */
export function formatIntensity(intensity: Intensity): string {
  switch (intensity.mode) {
    case 'percent':
      return `${intensity.value}%`;
    case 'rpe':
      return `@${intensity.value}`;
    case 'absolute':
      return `${intensity.value} kg`;
    case 'topset':
      return `${intensity.value}% top`;
    case 'topset_e1rm':
      return `${intensity.value}% e1RM`;
  }
}
