import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ProjectStore } from '../../state/project.store';
import { blockMetrics } from '../../domain/metrics';

@Component({
  selector: 'app-home',
  imports: [MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule],
  templateUrl: './home.html',
})
export class Home {
  protected readonly store = inject(ProjectStore);
  private readonly router = inject(Router);

  protected weekCount(blockId: string): number {
    const block = this.store.block(blockId);
    return block ? block.weeks : 0;
  }

  protected setCount(blockId: string): number {
    const block = this.store.block(blockId);
    return block ? blockMetrics(block).totalSets : 0;
  }

  protected addBlock(): void {
    const id = this.store.addBlock();
    this.router.navigate(['/block', id, 'setup']);
  }

  protected openBlock(id: string): void {
    this.router.navigate(['/block', id, 'setup']);
  }

  protected exportJson(): void {
    const blob = new Blob([this.store.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${this.store.project().name || 'block-maker'}.json`;
    a.click();
    URL.revokeObjectURL(url);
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
