import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Badge, NumberStepper, Select, SelectOption } from 'ui';
import { ProjectStore } from '../../state/project.store';
import {
  Exercise,
  INTENSITY_MODES,
  IntensityMode,
  MainLift,
  exerciseMode,
  isTempoVariant,
} from '../../domain/models';
import { REPS, SETS } from '../../domain/limits';
import {
  ACCESSORY_CATEGORIES,
  LIFT_VARIANTS,
  MAIN_LIFTS,
  accessoryCategory,
} from '../../domain/catalog';
import { linearRampValues, resolveIntensity } from '../../domain/ramp';
import { barLoadKg } from '../../domain/load';

interface WeekCell {
  week: number; // 0-based
  value: number;
  kg: number | null; // resolved bar weight, when derivable (e.g. % mode + 1RM)
  isTemplate: boolean;
}

/** The base modes every exercise can use; top-set-relative ones are added below. */
const BASE_MODES: IntensityMode[] = ['percent', 'rpe', 'absolute'];
const RELATIVE_MODES: IntensityMode[] = ['topset', 'topset_e1rm'];

@Component({
  selector: 'app-exercise-editor',
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    Badge,
    NumberStepper,
    Select,
  ],
  templateUrl: './exercise-editor.html',
})
export class ExerciseEditor {
  readonly blockId = input.required<string>();
  readonly dayIndex = input.required<number>();
  readonly weeks = input.required<number>();
  readonly exercise = input.required<Exercise>();

  protected readonly store = inject(ProjectStore);
  protected readonly mainLifts = MAIN_LIFTS;
  protected readonly accessoryCategoryNames = ACCESSORY_CATEGORIES.map((c) => c.name);
  protected readonly setsRange = SETS;
  protected readonly repsRange = REPS;

  /** Sentinel select value that switches an exercise into free-text mode. */
  protected readonly CUSTOM = '__custom__';

  protected readonly lift = computed<MainLift>(() => this.exercise().lift ?? 'Squat');
  protected readonly category = computed(
    () => this.exercise().category ?? ACCESSORY_CATEGORIES[0].name,
  );
  protected readonly isTempo = computed(() => isTempoVariant(this.exercise().name));

  /**
   * The catalog names on offer — main-lift variants or the accessory category's
   * exercises. One picker serves both, so custom-name handling exists once.
   */
  protected readonly nameChoices = computed(() =>
    this.exercise().isMain
      ? LIFT_VARIANTS[this.lift()]
      : accessoryCategory(this.category()).exercises,
  );
  protected readonly isCustomName = computed(
    () => !this.nameChoices().includes(this.exercise().name),
  );
  protected readonly nameOptions = computed<SelectOption[]>(() => [
    ...this.nameChoices().map((n) => ({ value: n, label: n })),
    { value: this.CUSTOM, label: 'Custom…' },
  ]);
  protected readonly nameSelectValue = computed(() =>
    this.isCustomName() ? this.CUSTOM : this.exercise().name,
  );

  protected readonly setsCount = computed(() => this.exercise().sets.length);
  protected readonly reps = computed(() => this.exercise().sets[0]?.reps ?? 0);
  protected readonly mode = computed(() => exerciseMode(this.exercise()));
  protected readonly modeSpec = computed(() => INTENSITY_MODES[this.mode()]);

  /** Top-set-relative modes are offered to main lifts that aren't the top set. */
  protected readonly modeOptions = computed<SelectOption[]>(() => {
    const ex = this.exercise();
    const modes = ex.isMain && !ex.isTopSet ? [...BASE_MODES, ...RELATIVE_MODES] : BASE_MODES;
    return modes.map((m) => ({ value: m, label: INTENSITY_MODES[m].label }));
  });

  /** Per-week increment for the auto-fill. Resets to a sensible per-mode
   *  default whenever the mode changes, but stays user-editable in between. */
  protected readonly rampStep = linkedSignal<number>(() => this.modeSpec().defaultStep);

  /** Live "Wk1 → WkN" preview of what Auto-fill will produce (post-cap). */
  protected readonly rampPreview = computed<{ first: number; last: number; clamped: boolean } | null>(
    () => {
      const weeks = this.weeks();
      if (weeks < 2) return null;
      const first = this.exercise().sets[0]?.intensity.value ?? 0;
      // Same helper the store writes with, so preview and result can't diverge.
      const last = linearRampValues(first, this.rampStep(), weeks, this.mode())[weeks - 1];
      return { first, last: last.value, clamped: last.capped };
    },
  );

  /** Resolved intensity value for each week (week 0 = template/base). */
  protected readonly weekCells = computed<WeekCell[]>(() => {
    const ex = this.exercise();
    const reps = this.reps();
    return Array.from({ length: this.weeks() }, (_, w) => {
      const intensity = resolveIntensity(ex, w);
      // Show kg only when it adds information — i.e. not for `absolute` (where
      // the value already IS kg). Needs a 1RM for the % / RPE modes.
      const raw =
        intensity && INTENSITY_MODES[intensity.mode].derivesKg
          ? barLoadKg({ reps, intensity }, ex.oneRepMax)
          : null;
      return {
        week: w,
        value: intensity?.value ?? 0,
        kg: raw == null ? null : Math.round(raw),
        isTemplate: w === 0,
      };
    });
  });

  protected setName(name: string): void {
    this.store.setExerciseName(this.blockId(), this.dayIndex(), this.exercise().id, name);
  }
  protected setLift(lift: MainLift): void {
    this.store.setExerciseLift(this.blockId(), this.dayIndex(), this.exercise().id, lift);
  }
  protected setTopSet(on: boolean): void {
    this.store.setExerciseTopSet(this.blockId(), this.dayIndex(), this.exercise().id, on);
  }
  protected setCategory(category: string): void {
    this.store.setExerciseCategory(this.blockId(), this.dayIndex(), this.exercise().id, category);
  }
  /** Pick a catalog entry, or `Custom…` to start typing a free-text name. */
  protected onPickName(value: string): void {
    this.setName(value === this.CUSTOM ? '' : value);
  }
  protected setTempo(tempo: string): void {
    this.store.setExerciseTempo(this.blockId(), this.dayIndex(), this.exercise().id, tempo);
  }
  protected setSets(count: number): void {
    this.store.setExerciseSetsCount(this.blockId(), this.dayIndex(), this.exercise().id, count);
  }
  protected setReps(reps: number): void {
    this.store.setExerciseReps(this.blockId(), this.dayIndex(), this.exercise().id, reps);
  }
  protected setMode(mode: IntensityMode): void {
    this.store.setExerciseIntensityMode(this.blockId(), this.dayIndex(), this.exercise().id, mode);
  }
  protected setOneRepMax(value: number): void {
    this.store.setExerciseOneRepMax(
      this.blockId(),
      this.dayIndex(),
      this.exercise().id,
      Number.isFinite(value) ? value : undefined,
    );
  }
  protected setWeekValue(week: number, value: number): void {
    if (!Number.isFinite(value)) return;
    this.store.setWeekIntensity(this.blockId(), this.dayIndex(), this.exercise().id, week, value);
  }
  protected setRampStep(value: number): void {
    this.rampStep.set(Number.isFinite(value) ? value : 0);
  }
  protected autoRamp(): void {
    this.store.applyLinearRamp(this.blockId(), this.dayIndex(), this.exercise().id, this.rampStep() || 0);
  }
  protected remove(): void {
    this.store.removeExercise(this.blockId(), this.dayIndex(), this.exercise().id);
  }
}
