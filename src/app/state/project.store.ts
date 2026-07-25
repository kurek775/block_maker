import { Injectable, computed, effect, signal } from '@angular/core';
import {
  Block,
  Day,
  Exercise,
  IntensityMode,
  MainLift,
  Project,
  SCHEMA_VERSION,
  SetPrescription,
  WeekOverride,
  clampIntensityValue,
  exerciseMode,
} from '../domain/models';
import { BLOCK_WEEKS, REPS, SETS, TRAINING_DAYS, clampTo } from '../domain/limits';
import { linearRampValues } from '../domain/ramp';
import { LIFT_VARIANTS, accessoryCategory } from '../domain/catalog';

const STORAGE_KEY = 'bm.project';
const SAVE_DEBOUNCE_MS = 400;

/** Starting prescription for a newly added exercise. */
const DEFAULT_MAIN_SET: SetPrescription = { reps: 5, intensity: { mode: 'percent', value: 70 } };
const DEFAULT_ACCESSORY_SET: SetPrescription = { reps: 10, intensity: { mode: 'rpe', value: 8 } };
const DEFAULT_SET_COUNT = 3;
const DEFAULT_BLOCK = { weeks: 4, trainingDays: 3 };

function uid(): string {
  return crypto.randomUUID();
}

function makeDays(count: number): Day[] {
  return Array.from({ length: count }, (_, i) => ({
    index: i + 1,
    label: `Day ${i + 1}`,
    exercises: [],
  }));
}

/** Grow/shrink the template days to `count`, preserving existing day content. */
function resizeDays(days: Day[], count: number): Day[] {
  if (count <= days.length) return days.slice(0, count);
  const extra = makeDays(count).slice(days.length);
  return [...days, ...extra];
}

function emptyProject(): Project {
  return { id: uid(), name: 'My Training', blocks: [], schemaVersion: SCHEMA_VERSION };
}

function uniformSets(count: number, base: SetPrescription): SetPrescription[] {
  return Array.from({ length: count }, () => ({
    reps: base.reps,
    intensity: { ...base.intensity },
  }));
}

/** Resize a uniform set list, preserving reps/intensity of the first set. */
function resizeUniform(sets: SetPrescription[], count: number): SetPrescription[] {
  return uniformSets(count, sets[0] ?? DEFAULT_MAIN_SET);
}

function newExercise(isMain: boolean): Exercise {
  if (isMain) {
    return {
      id: uid(),
      name: LIFT_VARIANTS['Squat'][0], // "Competition Squat"
      isMain: true,
      lift: 'Squat',
      sets: uniformSets(DEFAULT_SET_COUNT, DEFAULT_MAIN_SET),
      ramp: [],
    };
  }
  const cat = accessoryCategory(''); // first category
  return {
    id: uid(),
    name: cat.exercises[0],
    isMain: false,
    category: cat.name,
    sets: uniformSets(DEFAULT_SET_COUNT, DEFAULT_ACCESSORY_SET),
    ramp: [],
  };
}

/**
 * Single source of truth for the user's Project. Held in a signal, autosaved
 * (debounced) to localStorage. The only data store in the app — everything is
 * client-side, so the JSON export/import doubles as the cross-device backup.
 */
@Injectable({ providedIn: 'root' })
export class ProjectStore {
  readonly project = signal<Project>(this.load());
  readonly blocks = computed(() => this.project().blocks);

  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => this.scheduleSave(this.project()));
  }

  // --- queries ---

  block(id: string): Block | undefined {
    return this.project().blocks.find((b) => b.id === id);
  }

  // --- mutations ---

  setProjectName(name: string): void {
    this.project.update((p) => ({ ...p, name }));
  }

  addBlock(): string {
    const id = uid();
    const block: Block = {
      id,
      name: `Block ${this.project().blocks.length + 1}`,
      ...DEFAULT_BLOCK,
      templateWeek: makeDays(DEFAULT_BLOCK.trainingDays),
    };
    this.project.update((p) => ({ ...p, blocks: [...p.blocks, block] }));
    return id;
  }

  updateBlock(id: string, patch: Partial<Block>): void {
    this.project.update((p) => ({
      ...p,
      blocks: p.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  }

  setBlockName(id: string, name: string): void {
    this.updateBlock(id, { name });
  }

  setBlockWeeks(id: string, weeks: number): void {
    this.updateBlock(id, { weeks: clampTo(BLOCK_WEEKS, weeks) });
  }

  setBlockDays(id: string, days: number): void {
    const block = this.block(id);
    if (!block) return;
    const trainingDays = clampTo(TRAINING_DAYS, days);
    this.updateBlock(id, {
      trainingDays,
      templateWeek: resizeDays(block.templateWeek, trainingDays),
    });
  }

  removeBlock(id: string): void {
    this.project.update((p) => ({ ...p, blocks: p.blocks.filter((b) => b.id !== id) }));
  }

  // --- exercise mutations (operate on the Week-1 template) ---

  addExercise(blockId: string, dayIndex: number, isMain: boolean): void {
    const ex = newExercise(isMain);
    this.mutateDay(blockId, dayIndex, (d) => ({ ...d, exercises: [...d.exercises, ex] }));
  }

  removeExercise(blockId: string, dayIndex: number, exId: string): void {
    this.mutateDay(blockId, dayIndex, (d) => ({
      ...d,
      exercises: d.exercises.filter((ex) => ex.id !== exId),
    }));
  }

  setExerciseName(blockId: string, dayIndex: number, exId: string, name: string): void {
    this.mutateExercise(blockId, dayIndex, exId, (ex) => ({ ...ex, name }));
  }

  /** Change a main lift's category, resetting its variant to that lift's default. */
  setExerciseLift(blockId: string, dayIndex: number, exId: string, lift: MainLift): void {
    this.mutateExercise(blockId, dayIndex, exId, (ex) => ({
      ...ex,
      lift,
      name: LIFT_VARIANTS[lift][0],
    }));
  }

  setExerciseTempo(blockId: string, dayIndex: number, exId: string, tempo: string): void {
    this.mutateExercise(blockId, dayIndex, exId, (ex) => ({ ...ex, tempo: tempo || undefined }));
  }

  /**
   * Mark/unmark an exercise as its lift's top set for the day. Only one top set
   * per lift per day, so marking one clears any other top set of the same lift.
   */
  setExerciseTopSet(blockId: string, dayIndex: number, exId: string, on: boolean): void {
    this.mutateDay(blockId, dayIndex, (d) => {
      const target = d.exercises.find((e) => e.id === exId);
      const lift = target?.lift;
      return {
        ...d,
        exercises: d.exercises.map((ex) => {
          if (ex.id === exId) {
            // a top set can't be relative to itself — reset such a mode to RPE
            const relativeMode =
              ex.sets[0]?.intensity.mode === 'topset' ||
              ex.sets[0]?.intensity.mode === 'topset_e1rm';
            const sets =
              on && relativeMode
                ? ex.sets.map((s) => ({ ...s, intensity: { mode: 'rpe' as const, value: 8 } }))
                : ex.sets;
            return { ...ex, isTopSet: on, sets };
          }
          // clear other top sets of the same lift when turning this one on
          if (on && lift && ex.lift === lift && ex.isTopSet) return { ...ex, isTopSet: false };
          return ex;
        }),
      };
    });
  }

  /** Change an accessory's category, resetting its exercise to that category's first. */
  setExerciseCategory(blockId: string, dayIndex: number, exId: string, categoryName: string): void {
    const cat = accessoryCategory(categoryName);
    this.mutateExercise(blockId, dayIndex, exId, (ex) => ({
      ...ex,
      category: cat.name,
      name: cat.exercises[0],
    }));
  }

  setExerciseOneRepMax(blockId: string, dayIndex: number, exId: string, oneRepMax?: number): void {
    this.mutateExercise(blockId, dayIndex, exId, (ex) => ({ ...ex, oneRepMax }));
  }

  setExerciseSetsCount(blockId: string, dayIndex: number, exId: string, count: number): void {
    const n = clampTo(SETS, count);
    this.mutateExercise(blockId, dayIndex, exId, (ex) => ({ ...ex, sets: resizeUniform(ex.sets, n) }));
  }

  setExerciseReps(blockId: string, dayIndex: number, exId: string, reps: number): void {
    const r = clampTo(REPS, reps);
    this.mutateExercise(blockId, dayIndex, exId, (ex) => ({
      ...ex,
      sets: ex.sets.map((s) => ({ ...s, reps: r })),
    }));
  }

  setExerciseIntensityMode(blockId: string, dayIndex: number, exId: string, mode: IntensityMode): void {
    this.mutateExercise(blockId, dayIndex, exId, (ex) => ({
      ...ex,
      // re-tag values to the new mode AND clamp them to the new mode's ceiling
      // (e.g. 150 kg switched to %1RM becomes 100).
      sets: ex.sets.map((s) => ({
        ...s,
        intensity: { mode, value: clampIntensityValue(mode, s.intensity.value) },
      })),
      ramp: ex.ramp.map((w) =>
        w.intensity
          ? { ...w, intensity: { mode, value: clampIntensityValue(mode, w.intensity.value) } }
          : w,
      ),
    }));
  }

  setExerciseIntensityValue(blockId: string, dayIndex: number, exId: string, value: number): void {
    this.mutateExercise(blockId, dayIndex, exId, (ex) => ({
      ...ex,
      sets: ex.sets.map((s) => ({
        ...s,
        intensity: { ...s.intensity, value: clampIntensityValue(s.intensity.mode, value) },
      })),
    }));
  }

  // --- ramp mutations (per-week overrides; week 0 = template, edited above) ---

  /** Set (or clear, with null) the intensity override for a given week index. */
  setRampIntensityValue(
    blockId: string,
    dayIndex: number,
    exId: string,
    weekIndex: number,
    value: number | null,
  ): void {
    this.mutateRampWeek(blockId, dayIndex, exId, weekIndex, (ex) => {
      if (value == null) return { intensity: undefined };
      const mode = exerciseMode(ex);
      return { intensity: { mode, value: clampIntensityValue(mode, value) } };
    });
  }

  /** Override reps for a given week (week 0 edits the template instead). */
  setRampReps(blockId: string, dayIndex: number, exId: string, weekIndex: number, reps: number): void {
    this.mutateRampWeek(blockId, dayIndex, exId, weekIndex, () => ({ reps: clampTo(REPS, reps) }));
  }

  /** Override the set count for a given week (week 0 edits the template instead). */
  setRampSets(blockId: string, dayIndex: number, exId: string, weekIndex: number, count: number): void {
    this.mutateRampWeek(blockId, dayIndex, exId, weekIndex, () => ({ sets: clampTo(SETS, count) }));
  }

  /** Fill weeks 2..X with a linear step from the template intensity. */
  applyLinearRamp(blockId: string, dayIndex: number, exId: string, step: number): void {
    const block = this.block(blockId);
    if (!block) return;
    this.mutateExercise(blockId, dayIndex, exId, (ex) => {
      const mode = exerciseMode(ex);
      const base = ex.sets[0]?.intensity.value ?? 0;
      // Week 1 stays the template; later weeks get the (rounded, capped) step.
      const ramp: WeekOverride[] = linearRampValues(base, step, block.weeks, mode).map(
        ({ value }, w) => (w === 0 ? {} : { intensity: { mode, value } }),
      );
      return { ...ex, ramp };
    });
  }

  // --- week-indexed edits (the one place "week 0 == the template" is decided) ---

  setWeekIntensity(
    blockId: string,
    dayIndex: number,
    exId: string,
    weekIndex: number,
    value: number,
  ): void {
    if (weekIndex === 0) this.setExerciseIntensityValue(blockId, dayIndex, exId, value);
    else this.setRampIntensityValue(blockId, dayIndex, exId, weekIndex, value);
  }

  setWeekSets(blockId: string, dayIndex: number, exId: string, weekIndex: number, count: number): void {
    if (weekIndex === 0) this.setExerciseSetsCount(blockId, dayIndex, exId, count);
    else this.setRampSets(blockId, dayIndex, exId, weekIndex, count);
  }

  setWeekReps(blockId: string, dayIndex: number, exId: string, weekIndex: number, reps: number): void {
    if (weekIndex === 0) this.setExerciseReps(blockId, dayIndex, exId, reps);
    else this.setRampReps(blockId, dayIndex, exId, weekIndex, reps);
  }

  /** Merge a patch into one week's override, growing the ramp array as needed. */
  private mutateRampWeek(
    blockId: string,
    dayIndex: number,
    exId: string,
    weekIndex: number,
    patch: (ex: Exercise) => Partial<WeekOverride>,
  ): void {
    this.mutateExercise(blockId, dayIndex, exId, (ex) => {
      const ramp = ex.ramp.slice();
      while (ramp.length <= weekIndex) ramp.push({});
      ramp[weekIndex] = { ...ramp[weekIndex], ...patch(ex) };
      return { ...ex, ramp };
    });
  }

  private mutateDay(blockId: string, dayIndex: number, fn: (d: Day) => Day): void {
    this.project.update((p) => ({
      ...p,
      blocks: p.blocks.map((b) =>
        b.id !== blockId
          ? b
          : { ...b, templateWeek: b.templateWeek.map((d) => (d.index !== dayIndex ? d : fn(d))) },
      ),
    }));
  }

  private mutateExercise(
    blockId: string,
    dayIndex: number,
    exId: string,
    fn: (ex: Exercise) => Exercise,
  ): void {
    this.mutateDay(blockId, dayIndex, (d) => ({
      ...d,
      exercises: d.exercises.map((ex) => (ex.id !== exId ? ex : fn(ex))),
    }));
  }

  // --- backup ---

  exportJson(): string {
    return JSON.stringify(this.project(), null, 2);
  }

  importJson(text: string): boolean {
    try {
      const parsed = JSON.parse(text) as Project;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.blocks)) return false;
      this.project.set(parsed);
      return true;
    } catch {
      return false;
    }
  }

  resetToEmpty(): void {
    this.project.set(emptyProject());
  }

  // --- persistence ---

  private scheduleSave(snapshot: Project): void {
    if (typeof localStorage === 'undefined') return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    }, SAVE_DEBOUNCE_MS);
  }

  private load(): Project {
    if (typeof localStorage === 'undefined') return emptyProject();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyProject();
    try {
      const parsed = JSON.parse(raw) as Project;
      if (parsed && Array.isArray(parsed.blocks)) return parsed;
    } catch {
      /* corrupt storage — fall back to empty */
    }
    return emptyProject();
  }
}
