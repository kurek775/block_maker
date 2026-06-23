import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { StepNav } from 'ui';
import { ProjectStore } from '../../state/project.store';
import { downloadProjectXlsx } from '../../domain/export-xlsx';
import { BLOCK_STEPS, BLOCK_STEP_PATHS } from '../block-steps';

@Component({
  selector: 'app-export-view',
  imports: [MatButtonModule, MatIconModule, StepNav],
  templateUrl: './export-view.html',
})
export class ExportView {
  readonly id = input.required<string>();

  protected readonly store = inject(ProjectStore);
  private readonly router = inject(Router);

  protected readonly steps = BLOCK_STEPS;
  protected readonly block = computed(() => this.store.block(this.id()));

  protected download(): void {
    downloadProjectXlsx(this.store.project());
  }

  protected back(): void {
    this.router.navigate(['/block', this.id(), 'view']);
  }
  protected goToStep(id: string, index: number): void {
    this.router.navigate(['/block', id, BLOCK_STEP_PATHS[index]]);
  }
}
