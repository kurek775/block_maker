/**
 * Small HTTP helpers. Deliberately thin: with `node:http` the request body
 * arrives as raw bytes, which is exactly what Stripe webhook signature
 * verification needs — no body parser to work around.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';

/** Webhook payloads are a few kB; anything larger is a mistake or an attack. */
export const MAX_BODY_BYTES = 64 * 1024;

export class BodyTooLargeError extends Error {
  constructor() {
    super('Request body too large');
  }
}

/**
 * Refuse an oversized upload from its `Content-Length` alone, before any body
 * bytes arrive. Responding *after* the body starts flowing makes Node tear down
 * the socket, so the client sees a connection reset instead of our 413 — this
 * check is what lets an honest client get a real error.
 */
export function declaresOversizedBody(headers: IncomingMessage['headers']): boolean {
  const length = Number(headers['content-length']);
  return Number.isFinite(length) && length > MAX_BODY_BYTES;
}

/**
 * Collect the request body as raw bytes, aborting past {@link MAX_BODY_BYTES}
 * so an unbounded upload can't exhaust memory.
 */
export function readRawBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        // Stop buffering, but do NOT destroy the socket — the caller still has
        // to write a 413, and killing the connection here means the client sees
        // a reset instead of the error.
        req.pause();
        reject(new BodyTooLargeError());
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
  });
  res.end(payload);
}

export function sendError(res: ServerResponse, status: number, error: string): void {
  sendJson(res, status, { error });
}

/**
 * Client IP for rate limiting. `X-Forwarded-For` is only meaningful because this
 * service binds to loopback and is unreachable except through our own proxy; do
 * not trust it if you ever expose the port directly.
 */
export function clientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0];
  return first?.trim() || req.socket.remoteAddress || 'unknown';
}

/**
 * Fixed-window rate limiter, in memory. Enough for one process guarding an
 * unauthenticated endpoint; a multi-process deploy would need shared state.
 */
export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** True when the caller is allowed to proceed. */
  allow(key: string, now = Date.now()): boolean {
    const entry = this.hits.get(key);

    if (!entry || now >= entry.resetAt) {
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
      this.sweep(now);
      return true;
    }
    if (entry.count >= this.limit) return false;

    entry.count++;
    return true;
  }

  /** Drop expired entries so the map can't grow without bound. */
  private sweep(now: number): void {
    if (this.hits.size < 1000) return;
    for (const [key, entry] of this.hits) {
      if (now >= entry.resetAt) this.hits.delete(key);
    }
  }
}
