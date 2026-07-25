import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { StepNav } from 'ui';
import { downloadBlob } from '../../state/download';
import { BlockPage } from '../block-page';
import { BlockStep } from '../block-steps';
import { DonatePanel } from '../donate/donate-panel';

@Component({
  selector: 'app-export-view',
  imports: [MatButtonModule, MatIconModule, StepNav, DonatePanel],
  templateUrl: './export-view.html',
})
export class ExportView extends BlockPage {
  /** `exceljs` is the heaviest dep — fetch it on the click, not on page load. */
  protected async download(): Promise<void> {
    const { projectToXlsxFile } = await import('../../domain/xlsx-writer');
    const file = await projectToXlsxFile(this.store.project());
    downloadBlob(file.data, file.filename, file.type);
  }

  protected back(): void {
    this.goToStep(BlockStep.View);
  }
}
