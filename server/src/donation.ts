/**
 * Donation amount rules. Pure — no Stripe, no IO, so the rules that protect real
 * money are trivially testable.
 *
 * The client is untrusted: it proposes an amount, this module decides whether
 * that amount is allowed and converts it to the minor units Stripe expects.
 */

/** ISO code, lowercase as the Stripe API wants it. */
export const CURRENCY = 'czk';

/**
 * Haléře stopped circulating in 2008, so every amount is a whole koruna and the
 * conversion to minor units is a flat ×100.
 */
const MINOR_UNITS_PER_CZK = 100;

/**
 * Floor exists for fee efficiency, not greed: Stripe takes a percentage plus a
 * fixed per-transaction fee, so tiny donations are mostly eaten by the fee.
 */
export const MIN_CZK = 50;

/** Ceiling is a guard against typos and abuse, not a business limit. */
export const MAX_CZK = 50_000;

/** Suggested amounts shown as buttons; any value in range is still accepted. */
export const PRESETS_CZK: readonly number[] = [100, 250, 500];

/** What the client needs to render the donate panel. Served by GET /api/donate/config. */
export interface DonationConfig {
  currency: string;
  minCzk: number;
  maxCzk: number;
  presetsCzk: readonly number[];
}

export function donationConfig(): DonationConfig {
  return {
    currency: CURRENCY,
    minCzk: MIN_CZK,
    maxCzk: MAX_CZK,
    presetsCzk: PRESETS_CZK,
  };
}

export type AmountResult =
  | { ok: true; czk: number; minorUnits: number }
  | { ok: false; error: string };

/**
 * Validate a client-proposed donation amount.
 *
 * Rejects anything non-numeric, non-finite or out of range; rounds to whole
 * koruna. Never throws — the caller turns `ok: false` into a 400.
 */
export function validateAmountCzk(input: unknown): AmountResult {
  if (typeof input !== 'number' || !Number.isFinite(input)) {
    return { ok: false, error: 'amountCzk must be a finite number' };
  }

  const czk = Math.round(input);
  if (czk < MIN_CZK) {
    return { ok: false, error: `Minimum donation is ${MIN_CZK} CZK` };
  }
  if (czk > MAX_CZK) {
    return { ok: false, error: `Maximum donation is ${MAX_CZK} CZK` };
  }

  return { ok: true, czk, minorUnits: czk * MINOR_UNITS_PER_CZK };
}

/**
 * An idempotency key supplied by the client, so a double-click creates one
 * Checkout Session instead of two. Untrusted input, so it is length- and
 * charset-limited before being handed to Stripe.
 */
export function sanitizeRequestId(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  return /^[A-Za-z0-9_-]{8,64}$/.test(input) ? input : null;
}
