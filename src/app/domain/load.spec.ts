import { IntensityMode, SetPrescription } from './models';
import { GeneratedDay, GeneratedExercise } from './ramp';
import { barLoadKg, computeDayRefs, resolveLoadKg } from './load';

function set(reps: number, mode: IntensityMode, value: number): SetPrescription {
  return { reps, intensity: { mode, value } };
}

describe('barLoadKg', () => {
  it('absolute = kg', () => {
    expect(barLoadKg(set(5, 'absolute', 140))).toBe(140);
  });

  it('percent needs a 1RM', () => {
    expect(barLoadKg(set(5, 'percent', 80), 200)).toBe(160);
    expect(barLoadKg(set(5, 'percent', 80))).toBeNull();
  });

  it('rpe uses the chart and a 1RM', () => {
    expect(barLoadKg(set(1, 'rpe', 8), 200)).toBeCloseTo(0.922 * 200);
    expect(barLoadKg(set(1, 'rpe', 8))).toBeNull();
  });

  it('topset modes are not derivable without day context', () => {
    expect(barLoadKg(set(5, 'topset', 85), 200)).toBeNull();
  });
});

function squatDay(): GeneratedDay {
  const top: GeneratedExercise = {
    id: 't',
    name: 'Competition Squat',
    isMain: true,
    lift: 'Squat',
    isTopSet: true,
    oneRepMax: 200,
    sets: [set(1, 'rpe', 8)],
  };
  const backoff: GeneratedExercise = {
    id: 'b',
    name: 'Back-off',
    isMain: true,
    lift: 'Squat',
    sets: [set(5, 'topset', 85), set(5, 'topset', 85)],
  };
  const e1rm: GeneratedExercise = {
    id: 'e',
    name: 'e1RM back-off',
    isMain: true,
    lift: 'Squat',
    sets: [set(3, 'topset_e1rm', 80)],
  };
  return { index: 1, exercises: [top, backoff, e1rm] };
}

describe('top-set resolution', () => {
  it('derives top-set weight and e1RM for the lift', () => {
    const refs = computeDayRefs(squatDay());
    expect(refs.topWeight.Squat).toBeCloseTo(0.922 * 200); // ≈184.4
    expect(refs.e1rm.Squat).toBe(200);
  });

  it('resolves a % of top-set weight', () => {
    const day = squatDay();
    const refs = computeDayRefs(day);
    const backoff = day.exercises[1];
    expect(resolveLoadKg(backoff.sets[0], backoff, refs)).toBeCloseTo(0.85 * 0.922 * 200);
  });

  it('resolves a % of top-set e1RM', () => {
    const day = squatDay();
    const refs = computeDayRefs(day);
    const ex = day.exercises[2];
    expect(resolveLoadKg(ex.sets[0], ex, refs)).toBeCloseTo(0.8 * 200);
  });

  it('returns null when no top set exists for that lift', () => {
    const lonely: GeneratedExercise = {
      id: 'x',
      name: 'Bench back-off',
      isMain: true,
      lift: 'Bench',
      sets: [set(5, 'topset', 85)],
    };
    const refs = computeDayRefs({ index: 1, exercises: [lonely] });
    expect(resolveLoadKg(lonely.sets[0], lonely, refs)).toBeNull();
  });
});
