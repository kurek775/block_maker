/**
 * Block Maker donation API.
 *
 * Three routes, no framework, no database. Stripe's dashboard is the system of
 * record for payments, so there is no local state to persist or back up.
 *
 * Runs behind a reverse proxy (see deploy/Caddyfile) on loopback only.
 */

import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import Stripe from 'stripe';

import { loadConfig } from './config.js';
import { createDonationCheckout } from './checkout.js';
import { donationConfig } from './donation.js';
import { handleStripeWebhook } from './webhook.js';
import {
  BodyTooLargeError,
  RateLimiter,
  clientIp,
  declaresOversizedBody,
  readRawBody,
  sendError,
  sendJson,
} from './http.js';

const cfg = loadConfig();
const stripe = new Stripe(cfg.stripeSecretKey);

/** Session creation is unauthenticated, so it needs a cap per client. */
const checkoutLimiter = new RateLimiter(10, 5 * 60 * 1000);

function reject413(res: ServerResponse): void {
  res.setHeader('connection', 'close');
  sendError(res, 413, 'Request body too large');
}

async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // Path only — query strings are not used by any route.
  const path = (req.url ?? '/').split('?')[0] ?? '/';
  const method = req.method ?? 'GET';

  if (declaresOversizedBody(req.headers)) return reject413(res);

  if (method === 'GET' && path === '/api/health') {
    return sendJson(res, 200, { ok: true, testMode: cfg.testMode });
  }

  if (method === 'GET' && path === '/api/donate/config') {
    return sendJson(res, 200, donationConfig());
  }

  if (method === 'POST' && path === '/api/donate/checkout') {
    if (!checkoutLimiter.allow(clientIp(req))) {
      return sendError(res, 429, 'Too many attempts — please try again in a few minutes');
    }

    const raw = await readRawBody(req);
    let body: unknown;
    try {
      body = JSON.parse(raw.toString('utf8'));
    } catch {
      return sendError(res, 400, 'Body must be valid JSON');
    }
    if (typeof body !== 'object' || body === null) {
      return sendError(res, 400, 'Body must be a JSON object');
    }

    const result = await createDonationCheckout(stripe, cfg, body);
    return result.ok
      ? sendJson(res, 200, { url: result.url })
      : sendError(res, result.status, result.error);
  }

  if (method === 'POST' && path === '/api/stripe/webhook') {
    // Raw bytes, unparsed — required for signature verification.
    const raw = await readRawBody(req);
    const signature = req.headers['stripe-signature'];
    const result = handleStripeWebhook(
      stripe,
      cfg.stripeWebhookSecret,
      raw,
      Array.isArray(signature) ? signature[0] : signature,
    );
    return result.ok ? sendJson(res, 200, { received: true }) : sendError(res, 400, result.error);
  }

  sendError(res, 404, 'Not found');
}

function handle(req: IncomingMessage, res: ServerResponse): void {
  route(req, res).catch((err) => {
    // Backstop for a chunked body that lied about (or omitted) its length. The
    // socket is already mid-upload here, so a reset is the realistic outcome.
    if (err instanceof BodyTooLargeError) return reject413(res);

    console.error('[api] unhandled error', err);
    if (!res.headersSent) sendError(res, 500, 'Internal error');
  });
}

const server = createServer(handle);

// Clients that send `Expect: 100-continue` (curl does, for bodies over ~1 kB)
// wait for permission before uploading — the one point where an oversized
// request can be refused with a response the client will reliably receive.
server.on('checkContinue', (req, res) => {
  if (declaresOversizedBody(req.headers)) return reject413(res);
  res.writeContinue();
  handle(req, res);
});

server.listen(cfg.port, cfg.host, () => {
  console.log(
    `[api] listening on http://${cfg.host}:${cfg.port} ` +
      `(${cfg.testMode ? 'STRIPE TEST MODE' : 'STRIPE LIVE MODE'}, base ${cfg.publicBaseUrl})`,
  );
});

// systemd sends SIGTERM on `systemctl stop`/restart; finish in-flight requests.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    console.log(`[api] ${signal} received, shutting down`);
    server.close(() => process.exit(0));
  });
}
