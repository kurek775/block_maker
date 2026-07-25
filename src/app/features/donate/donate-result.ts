import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

export type DonateOutcome = 'thanks' | 'cancel';

/**
 * Landing page for Stripe's `success_url` / `cancel_url`.
 *
 * Note this page is NOT proof of payment — anyone can navigate straight to it.
 * That's fine here: nothing is unlocked, so it's purely a courtesy message. The
 * webhook is what actually records the payment.
 */
@Component({
  selector: 'app-donate-result',
  imports: [MatButtonModule, MatIconModule, RouterLink],
  templateUrl: './donate-result.html',
})
export class DonateResult {
  /** Bound from the route's `data` via withComponentInputBinding(). */
  readonly outcome = input.required<DonateOutcome>();

  protected readonly paid = computed(() => this.outcome() === 'thanks');
}
