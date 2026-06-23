import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Badge, Stat, StepNav } from 'ui';
import { ProjectStore } from '../../state/project.store';
import { GeneratedDay, GeneratedExercise, expandBlock } from '../../domain/ramp';
import { LiftMetrics, liftBreakdown } from '../../domain/metrics';
import { DayRefs, computeDayRefs, resolveLoadKg } from '../../domain/load';
import { IntensityMode, SetPrescription, exerciseDisplayName } from '../../domain/models';
import { BLOCK_STEPS, BLOCK_STEP_PATHS } from '../block-steps';

@Component({
  selector: 'app-block-view',
  imports: [MatButtonModule, MatIconModule, Badge, Stat, StepNav],
  templateUrl: './block-view.html',
})
export class BlockView {
  readonly id = input.required<string>();

  protected readonly store = inject(ProjectStore);
  private readonly router = inject(Router);

  protected readonly steps = BLOCK_STEPS;
  protected readonly block = computed(() => this.store.block(this.id()));
  protected readonly weeks = computed<GeneratedDay[][]>(() => {
    const b = this.block();
    return b ? expandBlock(b) : [];
  });

  /** Per-lift totals across the whole block. */
  protected readonly blockBreakdown = computed<LiftMetrics[]>(() =>
    liftBreakdown(this.weeks().flat()),
  );

  /** Per-lift totals for one week. */
  protected weekBreakdown(days: GeneratedDay[]): LiftMetrics[] {
    return liftBreakdown(days);
  }

  protected tons(value: number, complete: boolean): string {
    return complete ? Math.round(value).toLocaleString() : '—';
  }

  protected unit(mode: IntensityMode): string {
    switch (mode) {
      case 'percent':
        return '%';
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

  protected displayName(ex: { name: string; tempo?: string }): string {
    return exerciseDisplayName(ex);
  }

  protected dayRefs(day: GeneratedDay): DayRefs {
    return computeDayRefs(day);
  }

  /** Resolved bar weight (kg, rounded) for an exercise's first set, or null. */
  protected loadKg(ex: GeneratedExercise, refs: DayRefs): number | null {
    const first: SetPrescription | undefined = ex.sets[0];
    if (!first) return null;
    const kg = resolveLoadKg(first, ex, refs);
    return kg == null ? null : Math.round(kg);
  }

  // --- manual edits (week 0 edits the template; later weeks write overrides) ---

  protected editIntensity(week: number, dayIndex: number, exId: string, value: number): void {
    if (!Number.isFinite(value)) return;
    const b = this.block();
    if (!b) return;
    if (week === 0) this.store.setExerciseIntensityValue(b.id, dayIndex, exId, value);
    else this.store.setRampIntensityValue(b.id, dayIndex, exId, week, value);
  }

  protected editSets(week: number, dayIndex: number, exId: string, value: number): void {
    if (!Number.isFinite(value)) return;
    const b = this.block();
    if (!b) return;
    if (week === 0) this.store.setExerciseSetsCount(b.id, dayIndex, exId, value);
    else this.store.setRampSets(b.id, dayIndex, exId, week, value);
  }

  protected editReps(week: number, dayIndex: number, exId: string, value: number): void {
    if (!Number.isFinite(value)) return;
    const b = this.block();
    if (!b) return;
    if (week === 0) this.store.setExerciseReps(b.id, dayIndex, exId, value);
    else this.store.setRampReps(b.id, dayIndex, exId, week, value);
  }

  protected removeExercise(dayIndex: number, exId: string): void {
    const b = this.block();
    if (b) this.store.removeExercise(b.id, dayIndex, exId);
  }

  protected toDesigner(): void {
    this.router.navigate(['/block', this.id(), 'week']);
  }
  protected toExport(): void {
    this.router.navigate(['/block', this.id(), 'export']);
  }
  protected goToStep(id: string, index: number): void {
    this.router.navigate(['/block', id, BLOCK_STEP_PATHS[index]]);
  }
}
