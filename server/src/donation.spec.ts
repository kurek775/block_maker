import { describe, expect, it } from 'vitest';
import {
  MAX_CZK,
  MIN_CZK,
  PRESETS_CZK,
  donationConfig,
  sanitizeRequestId,
  validateAmountCzk,
} from './donation.js';

describe('validateAmountCzk', () => {
  it('accepts an in-range amount and converts to minor units', () => {
    expect(validateAmountCzk(250)).toEqual({ ok: true, czk: 250, minorUnits: 25_000 });
  });

  it('accepts the exact boundaries', () => {
    expect(validateAmountCzk(MIN_CZK).ok).toBe(true);
    expect(validateAmountCzk(MAX_CZK).ok).toBe(true);
  });

  it('rejects amounts below the floor and above the ceiling', () => {
    expect(validateAmountCzk(MIN_CZK - 1).ok).toBe(false);
    expect(validateAmountCzk(MAX_CZK + 1).ok).toBe(false);
    expect(validateAmountCzk(0).ok).toBe(false);
    expect(validateAmountCzk(-500).ok).toBe(false);
  });

  it('rounds to whole koruna, since haléře do not circulate', () => {
    expect(validateAmountCzk(100.4)).toMatchObject({ czk: 100, minorUnits: 10_000 });
    expect(validateAmountCzk(100.6)).toMatchObject({ czk: 101, minorUnits: 10_100 });
  });

  it('rejects anything that is not a finite number', () => {
    for (const bad of ['250', '250; DROP TABLE', null, undefined, {}, [], true, NaN, Infinity, -Infinity]) {
      expect(validateAmountCzk(bad).ok, `expected ${String(bad)} to be rejected`).toBe(false);
    }
  });

  it('never throws, whatever it is handed', () => {
    expect(() => validateAmountCzk(Symbol('x') as unknown)).not.toThrow();
  });

  it('every advertised preset is itself valid', () => {
    for (const preset of PRESETS_CZK) {
      expect(validateAmountCzk(preset).ok, `preset ${preset} must be accepted`).toBe(true);
    }
  });
});

describe('donationConfig', () => {
  it('advertises a coherent range in czk', () => {
    const cfg = donationConfig();
    expect(cfg.currency).toBe('czk');
    expect(cfg.minCzk).toBeLessThan(cfg.maxCzk);
    expect(cfg.presetsCzk.every((p) => p >= cfg.minCzk && p <= cfg.maxCzk)).toBe(true);
  });
});

describe('sanitizeRequestId', () => {
  it('accepts a uuid', () => {
    const id = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
    expect(sanitizeRequestId(id)).toBe(id);
  });

  it('rejects wrong types, wrong length and unsafe characters', () => {
    expect(sanitizeRequestId(undefined)).toBeNull();
    expect(sanitizeRequestId(12345678)).toBeNull();
    expect(sanitizeRequestId('short')).toBeNull();
    expect(sanitizeRequestId('a'.repeat(65))).toBeNull();
    expect(sanitizeRequestId('has spaces and !@#')).toBeNull();
  });
});
