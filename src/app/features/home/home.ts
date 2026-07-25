import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ProjectStore } from '../../state/project.store';
import { blockTotalSets } from '../../domain/metrics';
import { BlockStep, blockStepLink } from '../block-steps';
import { downloadText } from '../../state/download';

@Component({
  selector: 'app-home',
  imports: [MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule],
  templateUrl: './home.html',
})
export class Home {
  protected readonly store = inject(ProjectStore);
  private readonly router = inject(Router);

  /** One card per block, with its set count resolved once per store change. */
  protected readonly cards = computed(() =>
    this.store.blocks().map((block) => ({ block, totalSets: blockTotalSets(block) })),
  );

  protected addBlock(): void {
    this.openBlock(this.store.addBlock());
  }

  protected openBlock(id: string): void {
    this.router.navigate(blockStepLink(id, BlockStep.Setup));
  }

  protected exportJson(): void {
    const name = this.store.project().name || 'block-maker';
    downloadText(this.store.exportJson(), `${name}.json`, 'application/json');
  }

  protected importJson(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    file.text().then((text) => {
      if (!this.store.importJson(text)) {
        alert('Could not import: the file is not a valid Block Maker project.');
      }
      input.value = '';
    });
  }
}
