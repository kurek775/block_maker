import { describe, expect, it } from 'vitest';
import { MAX_BODY_BYTES, RateLimiter, declaresOversizedBody } from './http.js';

describe('declaresOversizedBody', () => {
  it('refuses a body that declares more than the cap', () => {
    expect(declaresOversizedBody({ 'content-length': String(MAX_BODY_BYTES + 1) })).toBe(true);
  });

  it('allows bodies at or under the cap', () => {
    expect(declaresOversizedBody({ 'content-length': String(MAX_BODY_BYTES) })).toBe(false);
    expect(declaresOversizedBody({ 'content-length': '42' })).toBe(false);
  });

  it('allows requests with no or unparseable length (the stream cap catches those)', () => {
    expect(declaresOversizedBody({})).toBe(false);
    expect(declaresOversizedBody({ 'content-length': 'banana' })).toBe(false);
  });
});

describe('RateLimiter', () => {
  it('allows up to the limit, then blocks', () => {
    const limiter = new RateLimiter(3, 60_000);
    expect([1, 2, 3].map(() => limiter.allow('ip', 0))).toEqual([true, true, true]);
    expect(limiter.allow('ip', 0)).toBe(false);
  });

  it('tracks each caller separately', () => {
    const limiter = new RateLimiter(1, 60_000);
    expect(limiter.allow('a', 0)).toBe(true);
    expect(limiter.allow('a', 0)).toBe(false);
    expect(limiter.allow('b', 0)).toBe(true);
  });

  it('resets once the window has elapsed', () => {
    const limiter = new RateLimiter(1, 1_000);
    expect(limiter.allow('ip', 0)).toBe(true);
    expect(limiter.allow('ip', 999)).toBe(false);
    expect(limiter.allow('ip', 1_000)).toBe(true);
  });
});
