import { Block, Intensity, SetPrescription } from './models';
import { blockMetrics, blockTotalSets, liftBreakdown, mergeBreakdowns, weekMetrics } from './metrics';
import { GeneratedDay, expandBlock } from './ramp';

function set(reps: number, mode: Intensity['mode'], value: number): SetPrescription {
  return { reps, intensity: { mode, value } };
}

function days(...exercises: GeneratedDay['exercises']): GeneratedDay[] {
  return [{ index: 1, exercises }];
}

describe('liftBreakdown', () => {
  it('groups sets and tonnage by lift, with accessories bucketed', () => {
    const result = liftBreakdown(
      days(
        { id: 's', name: 'Squat', isMain: true, lift: 'Squat', oneRepMax: 200, sets: [set(5, 'percent', 80), set(5, 'percent', 80)] },
        { id: 'b', name: 'Bench', isMain: true, lift: 'Bench', oneRepMax: 140, sets: [set(3, 'percent', 85)] },
        { id: 'c', name: 'Curl', isMain: false, sets: [set(10, 'absolute', 30)] },
      ),
    );

    const squat = result.find((r) => r.lift === 'Squat');
    const acc = result.find((r) => r.lift === 'Accessories');
    expect(squat?.totalSets).toBe(2);
    expect(squat?.tonnage).toBe(2 * 5 * 0.8 * 200);
    expect(acc?.totalSets).toBe(1);
    expect(acc?.tonnage).toBe(300);

    // ordered Squat, Bench, ..., Accessories last
    expect(result.map((r) => r.lift)).toEqual(['Squat', 'Bench', 'Accessories']);
  });
});

describe('weekMetrics', () => {
  it('counts sets and sums tonnage', () => {
    const m = weekMetrics(
      days(
        { id: 'a', name: 'Squat', isMain: true, oneRepMax: 200, sets: [set(5, 'percent', 80), set(5, 'percent', 80)] },
        { id: 'b', name: 'Curl', isMain: false, sets: [set(10, 'absolute', 30)] },
      ),
    );
    expect(m.totalSets).toBe(3);
    expect(m.tonnage).toBe(800 + 800 + 300);
    expect(m.tonnageComplete).toBe(true);
  });

  it('flags incomplete tonnage when a load is not derivable', () => {
    const m = weekMetrics(
      days({ id: 'a', name: 'Squat', isMain: true, sets: [set(5, 'rpe', 8), set(5, 'absolute', 100)] }),
    );
    expect(m.totalSets).toBe(2);
    expect(m.tonnage).toBe(500); // rpe set contributes nothing
    expect(m.tonnageComplete).toBe(false);
  });
});

/** Squat 3×5 ramping 75→80→85% over 3 weeks, with a known 1RM. */
function rampingBlock(): Block {
  return {
    id: 'b1',
    name: 'Block 1',
    weeks: 3,
    trainingDays: 1,
    templateWeek: [
      {
        index: 1,
        exercises: [
          {
            id: 'squat',
            name: 'Squat',
            isMain: true,
            oneRepMax: 200,
            sets: [set(5, 'percent', 75), set(5, 'percent', 75), set(5, 'percent', 75)],
            ramp: [{}, { intensity: { mode: 'percent', value: 80 } }, { intensity: { mode: 'percent', value: 85 } }],
          },
        ],
      },
    ],
  };
}

describe('blockMetrics', () => {
  it('aggregates per-week and totals, reflecting the ramp', () => {
    const m = blockMetrics(rampingBlock());
    expect(m.perWeek).toHaveLength(3);
    expect(m.perWeek[0].totalSets).toBe(3);

    // week tonnage = 3 sets × 5 reps × pct × 200
    const wk = (pct: number) => 3 * 5 * (pct / 100) * 200;
    expect(m.perWeek[0].tonnage).toBeCloseTo(wk(75));
    expect(m.perWeek[1].tonnage).toBeCloseTo(wk(80));
    expect(m.perWeek[2].tonnage).toBeCloseTo(wk(85));

    expect(m.totalSets).toBe(9);
    expect(m.tonnage).toBeCloseTo(wk(75) + wk(80) + wk(85));
    expect(m.tonnageComplete).toBe(true);
  });
});

describe('blockTotalSets', () => {
  it('matches blockMetrics.totalSets without materializing the block', () => {
    const b = rampingBlock();
    expect(blockTotalSets(b)).toBe(blockMetrics(b).totalSets);
  });

  it('honours per-week set overrides', () => {
    const b = rampingBlock();
    b.templateWeek[0].exercises[0].ramp[2] = { sets: 1 };
    expect(blockTotalSets(b)).toBe(3 + 3 + 1);
    expect(blockTotalSets(b)).toBe(blockMetrics(b).totalSets);
  });

  it('counts nothing for an exercise with no sets', () => {
    const b = rampingBlock();
    b.templateWeek[0].exercises[0].sets = [];
    expect(blockTotalSets(b)).toBe(0);
    expect(blockTotalSets(b)).toBe(blockMetrics(b).totalSets);
  });
});

describe('mergeBreakdowns', () => {
  it('sums per-week breakdowns into the same totals as one combined walk', () => {
    const weeks = expandBlock(rampingBlock());
    const merged = mergeBreakdowns(weeks.map(liftBreakdown));
    const combined = liftBreakdown(weeks.flat());

    expect(merged.map((m) => m.lift)).toEqual(combined.map((m) => m.lift));
    merged.forEach((m, i) => {
      expect(m.totalSets).toBe(combined[i].totalSets);
      expect(m.tonnage).toBeCloseTo(combined[i].tonnage);
      expect(m.tonnageComplete).toBe(combined[i].tonnageComplete);
    });
  });

  it('propagates incompleteness from any week', () => {
    const b = rampingBlock();
    b.templateWeek[0].exercises[0].oneRepMax = undefined; // % with no 1RM
    const merged = mergeBreakdowns(expandBlock(b).map(liftBreakdown));
    expect(merged[0].tonnageComplete).toBe(false);
  });
});
