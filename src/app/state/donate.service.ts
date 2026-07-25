import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';

/** Mirrors the API's `GET /api/donate/config`. The server owns these numbers. */
export interface DonationConfig {
  currency: string;
  minCzk: number;
  maxCzk: number;
  presetsCzk: number[];
}

export type DonateState = 'idle' | 'loading' | 'redirecting' | 'error';

/**
 * Talks to the donation API. Same-origin `/api`, so there is no base URL to
 * configure and no CORS involved.
 *
 * Deliberately isolated: nothing here is allowed to block or break the export.
 * If the API is unreachable, `config()` stays null and the panel hides itself
 * while the rest of the Export page keeps working.
 */
@Injectable({ providedIn: 'root' })
export class DonateService {
  private readonly http = inject(HttpClient);

  private readonly configState = signal<DonationConfig | null>(null);
  private readonly configTried = signal(false);

  readonly config = this.configState.asReadonly();
  /** True once we know the donation API is unavailable. */
  readonly unavailable = computed(() => this.configTried() && this.configState() === null);

  readonly state = signal<DonateState>('idle');
  readonly error = signal<string | null>(null);

  /**
   * The idempotency key for the current attempt. Reused while the amount is
   * unchanged, so a retry after a failed request reuses the same Stripe session
   * instead of creating a second one.
   */
  private requestId = crypto.randomUUID();
  private lastAmountCzk: number | null = null;

  /** Fetch the donation config once. Safe to call repeatedly. */
  loadConfig(): void {
    if (this.configTried()) return;
    this.configTried.set(true);

    this.http.get<DonationConfig>('/api/donate/config').subscribe({
      next: (cfg) => this.configState.set(cfg),
      error: () => this.configState.set(null), // panel hides; export unaffected
    });
  }

  /** Create a Checkout Session and hand the browser over to Stripe. */
  donate(amountCzk: number): void {
    if (this.state() === 'loading' || this.state() === 'redirecting') return;

    if (amountCzk !== this.lastAmountCzk) {
      this.requestId = crypto.randomUUID();
      this.lastAmountCzk = amountCzk;
    }

    this.state.set('loading');
    this.error.set(null);

    this.http
      .post<{ url: string }>('/api/donate/checkout', { amountCzk, requestId: this.requestId })
      .subscribe({
        next: ({ url }) => {
          this.state.set('redirecting');
          window.location.assign(url);
        },
        error: (err: unknown) => {
          this.state.set('error');
          this.error.set(messageOf(err));
        },
      });
  }

  reset(): void {
    this.state.set('idle');
    this.error.set(null);
  }
}

/** Prefer the API's own message; fall back to something non-technical. */
function messageOf(err: unknown): string {
  const apiError = (err as { error?: { error?: unknown } })?.error?.error;
  return typeof apiError === 'string' && apiError
    ? apiError
    : 'Payment is unavailable right now. Your export is unaffected.';
}
