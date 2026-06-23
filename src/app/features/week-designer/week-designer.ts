import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { StepNav } from 'ui';
import { ProjectStore } from '../../state/project.store';
import { ExerciseEditor } from './exercise-editor';
import { BLOCK_STEPS, BLOCK_STEP_PATHS } from '../block-steps';

@Component({
  selector: 'app-week-designer',
  imports: [MatButtonModule, MatIconModule, MatTabsModule, ExerciseEditor, StepNav],
  templateUrl: './week-designer.html',
})
export class WeekDesigner {
  readonly id = input.required<string>();

  protected readonly store = inject(ProjectStore);
  private readonly router = inject(Router);

  protected readonly steps = BLOCK_STEPS;
  protected readonly block = computed(() => this.store.block(this.id()));

  protected toSetup(): void {
    this.router.navigate(['/block', this.id(), 'setup']);
  }
  protected toView(): void {
    this.router.navigate(['/block', this.id(), 'view']);
  }
  protected goToStep(id: string, index: number): void {
    this.router.navigate(['/block', id, BLOCK_STEP_PATHS[index]]);
  }
}
