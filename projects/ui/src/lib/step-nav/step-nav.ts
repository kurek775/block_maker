import { Component, input, output } from '@angular/core';

/**
 * A compact horizontal wizard progress bar. Presentational + routing-agnostic:
 * it renders the steps and emits the index a user clicks; the caller decides
 * whether/where to navigate.
 */
@Component({
  selector: 'bm-step-nav',
  template: `
    <nav class="steps" aria-label="Block progress">
      <ol>
        @for (label of steps(); track label; let i = $index) {
          <li
            class="step"
            [class.is-active]="i === active()"
            [class.is-done]="i < active()"
          >
            <button
              type="button"
              [attr.aria-current]="i === active() ? 'step' : null"
              (click)="stepSelect.emit(i)"
            >
              <span class="marker" aria-hidden="true">
                @if (i < active()) {
                  <svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M3.5 8.5l3 3 6-7"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                } @else {
                  {{ i + 1 }}
                }
              </span>
              <span class="text">{{ label }}</span>
            </button>
          </li>
        }
      </ol>
    </nav>
  `,
  styleUrl: './step-nav.scss',
})
export class StepNav {
  readonly steps = input.required<readonly string[]>();
  readonly active = input.required<number>();
  readonly stepSelect = output<number>();
}
