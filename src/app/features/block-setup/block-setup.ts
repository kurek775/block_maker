import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { NumberStepper, StepNav } from 'ui';
import { ProjectStore } from '../../state/project.store';
import { BLOCK_STEPS, BLOCK_STEP_PATHS } from '../block-steps';

@Component({
  selector: 'app-block-setup',
  imports: [MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, NumberStepper, StepNav],
  templateUrl: './block-setup.html',
})
export class BlockSetup {
  /** Bound from the `:id` route param via withComponentInputBinding(). */
  readonly id = input.required<string>();

  protected readonly store = inject(ProjectStore);
  private readonly router = inject(Router);

  protected readonly steps = BLOCK_STEPS;
  protected readonly block = computed(() => this.store.block(this.id()));

  protected continue(): void {
    this.router.navigate(['/block', this.id(), 'week']);
  }

  protected goToStep(id: string, index: number): void {
    this.router.navigate(['/block', id, BLOCK_STEP_PATHS[index]]);
  }

  protected backHome(): void {
    this.router.navigate(['/']);
  }
}
