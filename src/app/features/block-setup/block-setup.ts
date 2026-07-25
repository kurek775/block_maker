import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { NumberStepper, StepNav } from 'ui';
import { BLOCK_WEEKS, TRAINING_DAYS } from '../../domain/limits';
import { BlockPage } from '../block-page';
import { BlockStep } from '../block-steps';

@Component({
  selector: 'app-block-setup',
  imports: [MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, NumberStepper, StepNav],
  templateUrl: './block-setup.html',
})
export class BlockSetup extends BlockPage {
  protected readonly weeksRange = BLOCK_WEEKS;
  protected readonly daysRange = TRAINING_DAYS;

  protected continue(): void {
    this.goToStep(BlockStep.Week);
  }

  protected backHome(): void {
    this.router.navigate(['/']);
  }
}
