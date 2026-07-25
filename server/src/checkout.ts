/**
 * Creates the Stripe Checkout Session for a one-off donation.
 *
 * The browser is redirected to the returned Stripe-hosted URL, so no card data
 * ever reaches this server or the Angular app (keeping us at PCI SAQ A).
 */

import type Stripe from 'stripe';
import type { Config } from './config.js';
import { CURRENCY, sanitizeRequestId, validateAmountCzk } from './donation.js';

export interface CheckoutRequest {
  amountCzk?: unknown;
  requestId?: unknown;
}

export type CheckoutResult =
  | { ok: true; url: string }
  | { ok: false; status: number; error: string };

export async function createDonationCheckout(
  stripe: Stripe,
  cfg: Config,
  body: CheckoutRequest,
): Promise<CheckoutResult> {
  // Never trust a client-supplied amount — this is the one check that matters.
  const amount = validateAmountCzk(body.amountCzk);
  if (!amount.ok) return { ok: false, status: 400, error: amount.error };

  const requestId = sanitizeRequestId(body.requestId);

  try {
    const session = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        // Renders the Checkout button as "Donate" rather than "Pay".
        submit_type: 'donate',
        // Stripe picks the customer's browser language; the app itself is English
        // but donors are mostly Czech, so neither hardcoded choice is right.
        locale: 'auto',
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: CURRENCY,
              unit_amount: amount.minorUnits,
              product_data: {
                name: 'Block Maker — support development',
                description: 'Voluntary contribution. The app stays free and nothing is unlocked.',
              },
            },
          },
        ],
        success_url: `${cfg.publicBaseUrl}/donate/thanks`,
        cancel_url: `${cfg.publicBaseUrl}/donate/cancel`,
        metadata: { source: 'block-maker', amountCzk: String(amount.czk) },
      },
      // Turns a double-click into one session instead of two.
      requestId ? { idempotencyKey: `donate_${requestId}` } : {},
    );

    if (!session.url) {
      return { ok: false, status: 502, error: 'Stripe did not return a checkout URL' };
    }
    return { ok: true, url: session.url };
  } catch (err) {
    // Log server-side detail, return something generic: Stripe error messages
    // can leak account configuration.
    console.error('[donate] checkout session failed', err);
    return { ok: false, status: 502, error: 'Could not reach the payment provider' };
  }
}
