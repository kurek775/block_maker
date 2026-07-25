/**
 * Stripe webhook receiver.
 *
 * Nothing in this app is gated behind payment, so this endpoint grants no
 * entitlement — its job is to be the authoritative record that money actually
 * moved (the success redirect is not evidence: users can navigate straight to
 * it, or close the tab before being redirected).
 *
 * Signature verification requires the EXACT raw bytes Stripe sent. Parsing the
 * body to JSON first — as any body-parser middleware would — breaks it.
 */

import type Stripe from 'stripe';

export type WebhookResult = { ok: true; type: string } | { ok: false; error: string };

export function handleStripeWebhook(
  stripe: Stripe,
  webhookSecret: string,
  rawBody: Buffer,
  signature: string | undefined,
): WebhookResult {
  if (!signature) return { ok: false, error: 'Missing stripe-signature header' };

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    // Usually one of: wrong webhook secret (test vs live), a body that was
    // re-serialized somewhere in the chain, or a genuinely forged request.
    const message = err instanceof Error ? err.message : 'unknown error';
    console.warn('[stripe] signature verification failed:', message);
    return { ok: false, error: 'Invalid signature' };
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      // Structured single line so `journalctl` stays greppable.
      console.log(
        '[donate] completed',
        JSON.stringify({
          eventId: event.id,
          sessionId: session.id,
          amountTotal: session.amount_total,
          currency: session.currency,
          email: session.customer_details?.email ?? null,
          livemode: event.livemode,
        }),
      );
      break;
    }

    case 'checkout.session.expired':
      console.log('[donate] abandoned', JSON.stringify({ eventId: event.id }));
      break;

    default:
      // Everything else is acknowledged and ignored — returning non-2xx would
      // make Stripe retry, and repeated failures disable the endpoint.
      break;
  }

  return { ok: true, type: event.type };
}
