import { epley1RM, rpePct } from './rpe';

describe('rpePct', () => {
  it('returns 1.0 for a single @10', () => {
    expect(rpePct(10, 1)).toBe(1.0);
  });

  it('matches the chart for 1 @8 and 5 @8', () => {
    expect(rpePct(8, 1)).toBeCloseTo(0.922);
    expect(rpePct(8, 5)).toBeCloseTo(0.811);
  });

  it('snaps RPE to the nearest 0.5 and clamps to 6..10', () => {
    expect(rpePct(8.2, 1)).toBe(rpePct(8, 1));
    expect(rpePct(11, 1)).toBe(rpePct(10, 1));
    expect(rpePct(3, 1)).toBe(rpePct(6, 1));
  });

  it('returns null outside the charted reps range', () => {
    expect(rpePct(8, 20)).toBeNull();
  });
});

describe('epley1RM', () => {
  it('computes weight × (1 + reps/30)', () => {
    expect(epley1RM(100, 5)).toBeCloseTo(116.667);
  });
});
