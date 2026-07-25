import { Component, computed } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Badge, Stat, StepNav } from 'ui';
import { expandBlock } from '../../domain/ramp';
import { LiftMetrics, liftBreakdown, mergeBreakdowns } from '../../domain/metrics';
import { computeDayRefs, firstSetLoadKg } from '../../domain/load';
import { INTENSITY_MODES, exerciseDisplayName } from '../../domain/models';
import { REPS, SETS } from '../../domain/limits';
import { BlockPage } from '../block-page';
import { BlockStep } from '../block-steps';

/** One editable exercise row, fully resolved for display. */
interface RowView {
  id: string;
  name: string;
  isTopSet: boolean;
  sets: number;
  reps: number;
  value: number;
  unit: string;
  kg: number | null;
}

interface DayView {
  index: number;
  label: string;
  rows: RowView[];
}

interface ChipView {
  lift: string;
  totalSets: number;
  tons: string;
}

interface WeekView {
  index: number; // 0-based
  chips: ChipView[];
  days: DayView[];
}

function tons(value: number, complete: boolean): string {
  return complete ? Math.round(value).toLocaleString() : '—';
}

@Component({
  selector: 'app-block-view',
  imports: [MatButtonModule, MatIconModule, Badge, Stat, StepNav],
  templateUrl: './block-view.html',
})
export class BlockView extends BlockPage {
  protected readonly setsRange = SETS;
  protected readonly repsRange = REPS;

  /**
   * The whole table, resolved once per change to the block. Everything the
   * template needs is a plain property read — no work per change-detection pass.
   */
  protected readonly weekViews = computed<WeekView[]>(() => {
    const b = this.block();
    if (!b) return [];
    return expandBlock(b).map((days, index) => ({
      index,
      chips: liftBreakdown(days).map((lm) => ({
        lift: lm.lift,
        totalSets: lm.totalSets,
        tons: tons(lm.tonnage, lm.tonnageComplete),
      })),
      days: days.map((day) => {
        const refs = computeDayRefs(day);
        return {
          index: day.index,
          label: day.label || `Day ${day.index}`,
          rows: day.exercises.map((ex) => {
            const first = ex.sets[0];
            return {
              id: ex.id,
              name: exerciseDisplayName(ex),
              isTopSet: !!ex.isTopSet,
              sets: ex.sets.length,
              reps: first?.reps ?? 0,
              value: first?.intensity.value ?? 0,
              unit: first ? INTENSITY_MODES[first.intensity.mode].unit : '',
              kg: firstSetLoadKg(ex, refs),
            };
          }),
        };
      }),
    }));
  });

  /** Per-lift totals across the whole block, folded from the per-week breakdowns. */
  protected readonly blockBreakdown = computed<LiftMetrics[]>(() => {
    const b = this.block();
    if (!b) return [];
    return mergeBreakdowns(expandBlock(b).map(liftBreakdown));
  });

  protected readonly blockStats = computed(() =>
    this.blockBreakdown().map((lm) => ({
      label: lm.lift,
      value: `${lm.totalSets} sets`,
      hint: `${tons(lm.tonnage, lm.tonnageComplete)} kg`,
    })),
  );

  // --- manual edits; the store decides that week 0 means "the template" ---

  /** The block id, or null when there's nothing sane to write. */
  private editable(value: number): string | null {
    const b = this.block();
    return b && Number.isFinite(value) ? b.id : null;
  }

  protected editIntensity(week: number, dayIndex: number, exId: string, value: number): void {
    const id = this.editable(value);
    if (id) this.store.setWeekIntensity(id, dayIndex, exId, week, value);
  }

  protected editSets(week: number, dayIndex: number, exId: string, value: number): void {
    const id = this.editable(value);
    if (id) this.store.setWeekSets(id, dayIndex, exId, week, value);
  }

  protected editReps(week: number, dayIndex: number, exId: string, value: number): void {
    const id = this.editable(value);
    if (id) this.store.setWeekReps(id, dayIndex, exId, week, value);
  }

  protected removeExercise(dayIndex: number, exId: string): void {
    const b = this.block();
    if (b) this.store.removeExercise(b.id, dayIndex, exId);
  }

  protected toDesigner(): void {
    this.goToStep(BlockStep.Week);
  }
  protected toExport(): void {
    this.goToStep(BlockStep.Export);
  }
}
