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
  IntensityMode,
  MainLift,
  clampIntensityValue,
  intensityMax,
  isTempoVariant,
} from '../../domain/models';
import {
  ACCESSORY_CATEGORIES,
  LIFT_VARIANTS,
  MAIN_LIFTS,
  accessoryCategory,
} from '../../domain/catalog';
import { resolveSets } from '../../domain/ramp';
import { barLoadKg } from '../../domain/load';

interface WeekCell {
  week: number; // 0-based
  value: number;
  kg: number | null; // resolved bar weight, when derivable (e.g. % mode + 1RM)
  isTemplate: boolean;
}

/** Round to one decimal place (matches the store's ramp rounding). */
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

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
  protected readonly modes: IntensityMode[] = ['percent', 'rpe', 'absolute'];
  protected readonly mainLifts = MAIN_LIFTS;

  /** Sentinel select value that switches an exercise into free-text mode. */
  protected readonly CUSTOM = '__custom__';

  protected readonly lift = computed<MainLift>(() => this.exercise().lift ?? 'Squat');
  protected readonly variants = computed(() => LIFT_VARIANTS[this.lift()]);
  protected readonly isTempo = computed(() => isTempoVariant(this.exercise().name));

  protected readonly isCustomVariant = computed(() => !this.variants().includes(this.exercise().name));
  protected readonly variantOptions = computed<SelectOption[]>(() => [
    ...this.variants().map((v) => ({ value: v, label: v })),
    { value: this.CUSTOM, label: 'Custom…' },
  ]);
  protected readonly variantSelectValue = computed(() =>
    this.isCustomVariant() ? this.CUSTOM : this.exercise().name,
  );

  protected readonly accessoryCategoryNames = ACCESSORY_CATEGORIES.map((c) => c.name);
  protected readonly category = computed(
    () => this.exercise().category ?? ACCESSORY_CATEGORIES[0].name,
  );
  protected readonly categoryExercises = computed(() => accessoryCategory(this.category()).exercises);
  protected readonly isCustomAccessory = computed(
    () => !this.categoryExercises().includes(this.exercise().name),
  );
  protected readonly accessoryOptions = computed<SelectOption[]>(() => [
    ...this.categoryExercises().map((e) => ({ value: e, label: e })),
    { value: this.CUSTOM, label: 'Custom…' },
  ]);
  protected readonly accessorySelectValue = computed(() =>
    this.isCustomAccessory() ? this.CUSTOM : this.exercise().name,
  );

  protected readonly setsCount = computed(() => this.exercise().sets.length);
  protected readonly reps = computed(() => this.exercise().sets[0]?.reps ?? 0);
  protected readonly mode = computed(() => this.exercise().sets[0]?.intensity.mode ?? 'percent');

  /** Top-set-relative modes are offered to main lifts that aren't the top set. */
  protected readonly modeOptions = computed<SelectOption[]>(() => {
    const opts: SelectOption[] = this.modes.map((m) => ({ value: m, label: this.modeLabel(m) }));
    const ex = this.exercise();
    if (ex.isMain && !ex.isTopSet) {
      opts.push({ value: 'topset', label: '% of top set' });
      opts.push({ value: 'topset_e1rm', label: '% of e1RM' });
    }
    return opts;
  });

  /** Per-week increment for the auto-fill. Resets to a sensible per-mode
   *  default whenever the mode changes, but stays user-editable in between. */
  protected readonly rampStep = linkedSignal<number>(() => this.defaultStep(this.mode()));

  /** Upper bound for the current mode (null = uncapped, e.g. kg). */
  protected readonly rampMax = computed(() => intensityMax(this.mode()));

  /** A short "capped at …" note shown only for bounded modes. */
  protected readonly capHint = computed<string | null>(() => {
    switch (this.mode()) {
      case 'rpe':
        return 'Capped at RPE 10';
      case 'percent':
        return 'Capped at 100%';
      case 'topset':
        return 'Capped at 100% of top set';
      case 'topset_e1rm':
        return 'Capped at 100% of e1RM';
      case 'absolute':
        return null;
    }
  });

  /** Live "Wk1 → WkN" preview of what Auto-fill will produce (post-cap). */
  protected readonly rampPreview = computed<{ first: number; last: number; clamped: boolean } | null>(
    () => {
      const weeks = this.weeks();
      if (weeks < 2) return null;
      const mode = this.mode();
      const first = this.exercise().sets[0]?.intensity.value ?? 0;
      const raw = round1(first + this.rampStep() * (weeks - 1));
      const last = clampIntensityValue(mode, raw);
      return { first, last, clamped: last !== raw };
    },
  );

  /** Resolved intensity value for each week (week 0 = template/base). */
  protected readonly weekCells = computed<WeekCell[]>(() => {
    const ex = this.exercise();
    const cells: WeekCell[] = [];
    for (let w = 0; w < this.weeks(); w++) {
      const set = resolveSets(ex, w)[0];
      // Show kg only when it adds information — i.e. not for `absolute`
      // (where the value already IS kg). Needs a 1RM for % / RPE modes.
      const raw = set && set.intensity.mode !== 'absolute' ? barLoadKg(set, ex.oneRepMax) : null;
      cells.push({
        week: w,
        value: set?.intensity.value ?? 0,
        kg: raw == null ? null : Math.round(raw),
        isTemplate: w === 0,
      });
    }
    return cells;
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
    if (week === 0) {
      this.store.setExerciseIntensityValue(this.blockId(), this.dayIndex(), this.exercise().id, value);
    } else {
      this.store.setRampIntensityValue(this.blockId(), this.dayIndex(), this.exercise().id, week, value);
    }
  }
  protected setRampStep(value: number): void {
    this.rampStep.set(Number.isFinite(value) ? value : 0);
  }
  protected autoRamp(): void {
    this.store.applyLinearRamp(this.blockId(), this.dayIndex(), this.exercise().id, this.rampStep() || 0);
  }

  /** A sensible default weekly increment for each intensity mode. */
  private defaultStep(mode: IntensityMode): number {
    return mode === 'rpe' ? 0.5 : 2.5;
  }
  protected remove(): void {
    this.store.removeExercise(this.blockId(), this.dayIndex(), this.exercise().id);
  }

  protected modeLabel(m: IntensityMode): string {
    switch (m) {
      case 'percent':
        return '%1RM';
      case 'rpe':
        return 'RPE';
      case 'absolute':
        return 'kg';
      case 'topset':
        return '% of top set';
      case 'topset_e1rm':
        return '% of e1RM';
    }
  }
  protected unitSuffix(): string {
    switch (this.mode()) {
      case 'percent':
        return '%1RM';
      case 'rpe':
        return 'RPE';
      case 'absolute':
        return 'kg';
      case 'topset':
        return '% top';
      case 'topset_e1rm':
        return '% e1RM';
    }
  }
}
