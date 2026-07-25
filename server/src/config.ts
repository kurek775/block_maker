/**
 * Environment configuration, validated once at startup so a misconfigured
 * deploy fails immediately and loudly rather than at the first payment.
 */

export interface Config {
  host: string;
  port: number;
  /** Public origin of the Angular app, e.g. https://blockmaker.cz (no trailing slash). */
  publicBaseUrl: string;
  stripeSecretKey: string;
  stripeWebhookSecret: string;
  /** True when running against Stripe test keys. */
  testMode: boolean;
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function port(): number {
  const raw = process.env['PORT']?.trim() ?? '3000';
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`PORT must be a valid port number, got: ${raw}`);
  }
  return value;
}

function publicBaseUrl(): string {
  const raw = required('PUBLIC_BASE_URL');
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`PUBLIC_BASE_URL must be an absolute URL, got: ${raw}`);
  }
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') {
    throw new Error('PUBLIC_BASE_URL must use https (except for localhost)');
  }
  return url.origin; // drops any path/trailing slash
}

export function loadConfig(): Config {
  const stripeSecretKey = required('STRIPE_SECRET_KEY');

  return {
    // Bind to loopback by default: the service is meant to sit behind a reverse
    // proxy, and binding 0.0.0.0 would expose it directly, bypassing TLS,
    // rate limits and access logs.
    host: process.env['HOST']?.trim() ?? '127.0.0.1',
    port: port(),
    publicBaseUrl: publicBaseUrl(),
    stripeSecretKey,
    stripeWebhookSecret: required('STRIPE_WEBHOOK_SECRET'),
    testMode: stripeSecretKey.startsWith('sk_test_'),
  };
}
