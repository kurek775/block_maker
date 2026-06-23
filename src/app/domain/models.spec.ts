import { clampIntensityValue, intensityMax } from './models';

describe('intensityMax', () => {
  it('caps RPE at 10', () => {
    expect(intensityMax('rpe')).toBe(10);
  });

  it('caps every percentage-based mode at 100', () => {
    expect(intensityMax('percent')).toBe(100);
    expect(intensityMax('topset')).toBe(100);
    expect(intensityMax('topset_e1rm')).toBe(100);
  });

  it('leaves absolute (kg) uncapped', () => {
    expect(intensityMax('absolute')).toBeNull();
  });
});

describe('clampIntensityValue', () => {
  it('clamps above the ceiling', () => {
    expect(clampIntensityValue('percent', 130)).toBe(100);
    expect(clampIntensityValue('rpe', 11)).toBe(10);
  });

  it('passes through valid values', () => {
    expect(clampIntensityValue('percent', 82.5)).toBe(82.5);
    expect(clampIntensityValue('rpe', 8)).toBe(8);
  });

  it('never returns a negative value', () => {
    expect(clampIntensityValue('rpe', -3)).toBe(0);
  });

  it('does not cap absolute loads', () => {
    expect(clampIntensityValue('absolute', 350)).toBe(350);
  });
});
