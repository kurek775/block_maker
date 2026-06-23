import { Component, input } from '@angular/core';

export type BadgeTone = 'brand' | 'accent' | 'warn' | 'neutral';

/** A small, theme-aware status chip (Main / Accessory / TOP …). */
@Component({
  selector: 'bm-badge',
  template: `<span class="badge" [attr.data-tone]="tone()"><ng-content /></span>`,
  styleUrl: './badge.scss',
})
export class Badge {
  readonly tone = input<BadgeTone>('neutral');
}
