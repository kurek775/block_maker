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

/** Round to one decimal place — the precision every intensity value is kept at. */
export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * The intensity mode an exercise is prescribed in. All of an exercise's sets
 * share one mode, so the first set decides it; `percent` is the fallback for an
 * exercise with no sets.
 */
export function exerciseMode(ex: Pick<Exercise, 'sets'>): IntensityMode {
  return ex.sets[0]?.intensity.mode ?? 'percent';
}

/** Everything that varies from one intensity mode to the next, in one place. */
export interface IntensityModeSpec {
  /** Long form, for pickers and section headers, e.g. "% of top set". */
  label: string;
  /** Short form shown inline next to a value, e.g. "% top". */
  unit: string;
  /** Ceiling for auto-fill and manual edits; null = uncapped (kg). */
  max: number | null;
  /** A sensible per-week increment for the ramp auto-fill. */
  defaultStep: number;
  /** The "capped at …" hint; null for uncapped modes. */
  capHint: string | null;
  /** True when a kg equivalent adds information (i.e. the value isn't already kg). */
  derivesKg: boolean;
  /** Human-readable rendering of a value, e.g. "80%", "@8", "140 kg". */
  format: (value: number) => string;
}

/**
 * Single source of truth for per-mode behaviour. Adding a mode means adding one
 * entry here — nothing downstream switches on `IntensityMode`.
 */
export const INTENSITY_MODES: Record<IntensityMode, IntensityModeSpec> = {
  percent: {
    label: '%1RM',
    unit: '%',
    max: 100,
    defaultStep: 2.5,
    capHint: 'Capped at 100%',
    derivesKg: true,
    format: (v) => `${v}%`,
  },
  rpe: {
    label: 'RPE',
    unit: 'RPE',
    max: 10,
    defaultStep: 0.5,
    capHint: 'Capped at RPE 10',
    derivesKg: true,
    format: (v) => `@${v}`,
  },
  absolute: {
    label: 'kg',
    unit: 'kg',
    max: null,
    defaultStep: 2.5,
    capHint: null,
    derivesKg: false,
    format: (v) => `${v} kg`,
  },
  topset: {
    label: '% of top set',
    unit: '% top',
    max: 100,
    defaultStep: 2.5,
    capHint: 'Capped at 100% of top set',
    derivesKg: true,
    format: (v) => `${v}% top`,
  },
  topset_e1rm: {
    label: '% of e1RM',
    unit: '% e1RM',
    max: 100,
    defaultStep: 2.5,
    capHint: 'Capped at 100% of e1RM',
    derivesKg: true,
    format: (v) => `${v}% e1RM`,
  },
};

/**
 * The largest sensible value for an intensity mode — the ceiling for auto-fill
 * and manual edits. RPE tops out at 10; every percentage-based mode at 100%.
 * `absolute` (kg) has no inherent ceiling, so it returns `null` (uncapped).
 */
export function intensityMax(mode: IntensityMode): number | null {
  return INTENSITY_MODES[mode].max;
}

/** Clamp an intensity value into the valid range for its mode: [0, max]. */
export function clampIntensityValue(mode: IntensityMode, value: number): number {
  const lower = Math.max(0, value);
  const max = intensityMax(mode);
  return max == null ? lower : Math.min(lower, max);
}

/** Human-readable rendering of an intensity value, e.g. "80%", "@8", "140 kg". */
export function formatIntensity(intensity: Intensity): string {
  return INTENSITY_MODES[intensity.mode].format(intensity.value);
}
