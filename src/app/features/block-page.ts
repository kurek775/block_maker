import { Directive, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { ProjectStore } from '../state/project.store';
import { BLOCK_STEPS, blockStepLink } from './block-steps';

/**
 * Shared plumbing for the four `/block/:id/*` pages: the block under edit and
 * the step-nav that moves between them.
 */
@Directive()
export abstract class BlockPage {
  /** Bound from the `:id` route param via withComponentInputBinding(). */
  readonly id = input.required<string>();

  protected readonly store = inject(ProjectStore);
  protected readonly router = inject(Router);

  protected readonly steps = BLOCK_STEPS;
  protected readonly block = computed(() => this.store.block(this.id()));

  /** Go to another step of this block — see {@link BlockStep}. */
  protected goToStep(step: number): void {
    this.router.navigate(blockStepLink(this.id(), step));
  }
}
