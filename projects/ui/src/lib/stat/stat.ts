import { Component, input } from '@angular/core';

/** A small metric tile: big value, caption, optional hint. */
@Component({
  selector: 'bm-stat',
  template: `
    <div class="stat">
      <div class="value">{{ value() }}</div>
      <div class="label">{{ label() }}</div>
      @if (hint()) {
        <div class="hint">{{ hint() }}</div>
      }
    </div>
  `,
  styleUrl: './stat.scss',
})
export class Stat {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly hint = input<string>();
}
