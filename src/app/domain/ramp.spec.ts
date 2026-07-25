import { Block, Exercise, Intensity } from './models';
import { expandBlock, generateWeek, linearRampValues, resolveIntensity, resolveSets } from './ramp';

function intensity(mode: Intensity['mode'], value: number): Intensity {
  return { mode, value };
}

/** Squat: 3 sets × 5 reps @ 75%, with a 4-week intensity ramp. */
function squat(): Exercise {
  return {
    id: 'squat',
    name: 'Squat',
    isMain: true,
    oneRepMax: 200,
    sets: [
      { reps: 5, intensity: intensity('percent', 75) },
      { reps: 5, intensity: intensity('percent', 75) },
      { reps: 5, intensity: intensity('percent', 75) },
    ],
    ramp: [
      {}, // week 1 = template
      { intensity: intensity('percent', 80) }, // week 2
      { intensity: intensity('percent', 85), reps: 3 }, // week 3
      { sets: 1, intensity: intensity('percent', 90), reps: 1 }, // week 4 (top single)
    ],
  };
}

function block(): Block {
  return {
    id: 'b1',
    name: 'Block 1',
    weeks: 4,
    trainingDays: 1,
    templateWeek: [{ index: 1, label: 'Day 1', exercises: [squat()] }],
  };
}

describe('resolveSets', () => {
  it('returns the template unchanged for an empty override (week 1)', () => {
    const sets = resolveSets(squat(), 0);
    expect(sets).toHaveLength(3);
    expect(sets.every((s) => s.reps === 5 && s.intensity.value === 75)).toBe(true);
  });

  it('applies an intensity override to every set', () => {
    const sets = resolveSets(squat(), 1);
    expect(sets).toHaveLength(3);
    expect(sets.every((s) => s.intensity.value === 80)).toBe(true);
    expect(sets.every((s) => s.reps === 5)).toBe(true);
  });

  it('applies reps and intensity overrides together', () => {
    const sets = resolveSets(squat(), 2);
    expect(sets.every((s) => s.reps === 3 && s.intensity.value === 85)).toBe(true);
  });

  it('resizes the set count down (top single)', () => {
    const sets = resolveSets(squat(), 3);
    expect(sets).toHaveLength(1);
    expect(sets[0]).toEqual({ reps: 1, intensity: intensity('percent', 90) });
  });

  it('grows the set count by repeating the last set', () => {
    const ex = squat();
    ex.ramp[1] = { sets: 5 };
    const sets = resolveSets(ex, 1);
    expect(sets).toHaveLength(5);
    expect(sets.every((s) => s.reps === 5 && s.intensity.value === 75)).toBe(true);
  });

  it('falls back to the template when no ramp entry exists for the week', () => {
    const ex = squat();
    ex.ramp = []; // no entries at all
    const sets = resolveSets(ex, 3);
    expect(sets).toHaveLength(3);
    expect(sets.every((s) => s.intensity.value === 75)).toBe(true);
  });

  it('does not alias or mutate the template sets', () => {
    const ex = squat();
    const sets = resolveSets(ex, 0);
    sets[0].reps = 99;
    sets[0].intensity.value = 1;
    expect(ex.sets[0].reps).toBe(5);
    expect(ex.sets[0].intensity.value).toBe(75);
  });
});

describe('generateWeek', () => {
  it('week 0 materializes the template', () => {
    const days = generateWeek(block(), 0);
    expect(days).toHaveLength(1);
    expect(days[0].label).toBe('Day 1');
    expect(days[0].exercises[0].sets).toHaveLength(3);
    expect(days[0].exercises[0].oneRepMax).toBe(200);
  });

  it('later weeks reflect the ramp', () => {
    const days = generateWeek(block(), 3);
    expect(days[0].exercises[0].sets).toHaveLength(1);
    expect(days[0].exercises[0].sets[0].intensity.value).toBe(90);
  });
});

describe('expandBlock', () => {
  it('produces exactly block.weeks weeks in order', () => {
    const weeks = expandBlock(block());
    expect(weeks).toHaveLength(4);
    expect(weeks[0][0].exercises[0].sets[0].intensity.value).toBe(75);
    expect(weeks[1][0].exercises[0].sets[0].intensity.value).toBe(80);
    expect(weeks[3][0].exercises[0].sets).toHaveLength(1);
  });
});

describe('linearRampValues', () => {
  it('steps from the base once per week, rounded to one decimal', () => {
    const values = linearRampValues(70, 2.5, 4, 'percent').map((v) => v.value);
    expect(values).toEqual([70, 72.5, 75, 77.5]);
  });

  it('caps at the mode ceiling and flags which weeks were capped', () => {
    const pct = linearRampValues(70, 20, 4, 'percent');
    expect(pct.map((v) => v.value)).toEqual([70, 90, 100, 100]);
    expect(pct.map((v) => v.capped)).toEqual([false, false, true, true]);

    const rpe = linearRampValues(8, 1, 4, 'rpe');
    expect(rpe.map((v) => v.value)).toEqual([8, 9, 10, 10]);
  });

  it('leaves kg (absolute) uncapped', () => {
    const kg = linearRampValues(100, 25, 3, 'absolute');
    expect(kg.map((v) => v.value)).toEqual([100, 125, 150]);
    expect(kg.every((v) => !v.capped)).toBe(true);
  });

  it('is empty for a zero-week block', () => {
    expect(linearRampValues(70, 2.5, 0, 'percent')).toEqual([]);
  });
});

describe('resolveIntensity', () => {
  it('prefers the week override, falling back to the template', () => {
    expect(resolveIntensity(squat(), 0)?.value).toBe(75);
    expect(resolveIntensity(squat(), 1)?.value).toBe(80);
    // a week past the ramp inherits the template
    expect(resolveIntensity(squat(), 9)?.value).toBe(75);
  });

  it('agrees with resolveSets on the first set', () => {
    for (let w = 0; w < 4; w++) {
      expect(resolveIntensity(squat(), w)).toEqual(resolveSets(squat(), w)[0].intensity);
    }
  });
});
