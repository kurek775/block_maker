import { Component, computed, input, output } from '@angular/core';

export interface SelectOption {
  value: string;
  label: string;
}

/**
 * A themed select. Accepts plain `string[]` or `{value,label}[]`. Pairs `value`
 * with `valueChange`, so callers can use `[(value)]` or `(valueChange)`.
 */
@Component({
  selector: 'bm-select',
  template: `
    <label class="field">
      @if (label()) {
        <span class="label">{{ label() }}</span>
      }
      <span class="control">
        <select
          [value]="value()"
          [attr.aria-label]="label() || ariaLabel()"
          (change)="onChange($event)"
        >
          @if (placeholder()) {
            <option value="" disabled>{{ placeholder() }}</option>
          }
          @for (opt of normalized(); track opt.value) {
            <option [value]="opt.value">{{ opt.label }}</option>
          }
        </select>
        <span class="chevron" aria-hidden="true">
          <svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
      </span>
    </label>
  `,
  styleUrl: './select.scss',
})
export class Select {
  readonly label = input<string>();
  readonly ariaLabel = input<string>('');
  readonly value = input.required<string>();
  readonly placeholder = input<string>();
  readonly options = input.required<readonly (string | SelectOption)[]>();
  readonly valueChange = output<string>();

  protected readonly normalized = computed<SelectOption[]>(() =>
    this.options().map((o) => (typeof o === 'string' ? { value: o, label: o } : o)),
  );

  protected onChange(event: Event): void {
    this.valueChange.emit((event.target as HTMLSelectElement).value);
  }
}
