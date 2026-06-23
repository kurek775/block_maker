import {
  ACCESSORY_CATEGORIES,
  LIFTS,
  LIFT_VARIANTS,
  MAIN_LIFTS,
  accessoryCategory,
} from './catalog';

describe('catalog (JSON source)', () => {
  it('exposes the three main lifts with their variants', () => {
    expect(MAIN_LIFTS).toEqual(['Squat', 'Bench', 'Deadlift']);
    expect(LIFT_VARIANTS.Bench).toContain('Larsen Press');
    expect(LIFT_VARIANTS.Bench).toContain('Close-Grip Bench');
    expect(LIFT_VARIANTS.Deadlift).toContain('Sumo Deadlift');
  });

  it('every lift variant list starts with the competition lift', () => {
    for (const lift of LIFTS) {
      expect(lift.variants[0].startsWith('Competition')).toBe(true);
    }
  });

  it('exposes non-empty accessory categories', () => {
    expect(ACCESSORY_CATEGORIES.length).toBeGreaterThan(3);
    expect(ACCESSORY_CATEGORIES.every((c) => c.exercises.length > 0)).toBe(true);
  });

  it('accessoryCategory finds by name and falls back to the first', () => {
    expect(accessoryCategory('Back').name).toBe('Back');
    expect(accessoryCategory('does-not-exist')).toBe(ACCESSORY_CATEGORIES[0]);
  });
});
