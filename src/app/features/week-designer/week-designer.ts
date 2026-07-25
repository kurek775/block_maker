import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { StepNav } from 'ui';
import { ExerciseEditor } from './exercise-editor';
import { BlockPage } from '../block-page';
import { BlockStep } from '../block-steps';

@Component({
  selector: 'app-week-designer',
  imports: [MatButtonModule, MatIconModule, MatTabsModule, ExerciseEditor, StepNav],
  templateUrl: './week-designer.html',
})
export class WeekDesigner extends BlockPage {
  protected toSetup(): void {
    this.goToStep(BlockStep.Setup);
  }
  protected toView(): void {
    this.goToStep(BlockStep.View);
  }
}
