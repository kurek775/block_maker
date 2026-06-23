import { Component, input, output } from '@angular/core';

/** A compact −/value/+ stepper. Emits the new value; stays controlled. */
@Component({
  selector: 'bm-number-stepper',
  template: `
    <div class="stepper">
      @if (label()) {
        <span class="label">{{ label() }}</span>
      }
      <div class="controls">
        <button type="button" aria-label="decrease" (click)="step(-1)" [disabled]="value() <= min()">
          −
        </button>
        <span class="value">{{ value() }}</span>
        <button type="button" aria-label="increase" (click)="step(1)" [disabled]="value() >= max()">
          +
        </button>
      </div>
    </div>
  `,
  styleUrl: './number-stepper.scss',
})
export class NumberStepper {
  readonly label = input<string>();
  readonly value = input.required<number>();
  readonly min = input(0);
  readonly max = input(999);
  readonly stepBy = input(1);
  readonly valueChange = output<number>();

  protected step(dir: number): void {
    const next = this.value() + dir * this.stepBy();
    if (next < this.min() || next > this.max()) return;
    this.valueChange.emit(next);
  }
}
