import { TestBed } from '@angular/core/testing';
import { ProjectStore } from './project.store';

describe('ProjectStore', () => {
  let store: ProjectStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    store = TestBed.inject(ProjectStore);
    store.resetToEmpty();
  });

  it('adds a block with sensible defaults and template days', () => {
    const id = store.addBlock();
    const block = store.block(id);
    expect(block?.weeks).toBe(4);
    expect(block?.trainingDays).toBe(3);
    expect(block?.templateWeek).toHaveLength(3);
  });

  it('resizes template days when day count changes', () => {
    const id = store.addBlock();
    store.setBlockDays(id, 5);
    expect(store.block(id)?.templateWeek).toHaveLength(5);
    store.setBlockDays(id, 2);
    expect(store.block(id)?.templateWeek).toHaveLength(2);
  });

  it('clamps weeks and days to valid ranges', () => {
    const id = store.addBlock();
    store.setBlockWeeks(id, 999);
    store.setBlockDays(id, 99);
    expect(store.block(id)?.weeks).toBe(52);
    expect(store.block(id)?.trainingDays).toBe(7);
  });

  it('round-trips through JSON export/import', () => {
    const id = store.addBlock();
    store.setBlockName(id, 'Peak');
    const json = store.exportJson();

    store.resetToEmpty();
    expect(store.blocks()).toHaveLength(0);

    expect(store.importJson(json)).toBe(true);
    expect(store.block(id)?.name).toBe('Peak');
  });

  it('rejects invalid imports', () => {
    expect(store.importJson('not json')).toBe(false);
    expect(store.importJson('{"foo":1}')).toBe(false);
  });

  it('removes a block', () => {
    const id = store.addBlock();
    store.removeBlock(id);
    expect(store.block(id)).toBeUndefined();
  });

  describe('intensity caps', () => {
    /** First exercise on day 1 of a block. */
    const firstEx = (blockId: string) => store.block(blockId)!.templateWeek[0].exercises[0];

    it('caps an auto-filled %1RM ramp at 100%', () => {
      const id = store.addBlock(); // 4 weeks
      store.addExercise(id, 1, true); // main lift: percent, base 70
      const ex = firstEx(id);

      store.applyLinearRamp(id, 1, ex.id, 20); // 70 → 90 → 110 → 130 (raw)

      const values = firstEx(id).ramp.map((w) => w.intensity?.value ?? 70);
      expect(Math.max(...values)).toBe(100);
    });

    it('caps an auto-filled RPE ramp at 10', () => {
      const id = store.addBlock();
      store.addExercise(id, 1, false); // accessory: rpe, base 8
      const ex = firstEx(id);

      store.applyLinearRamp(id, 1, ex.id, 1); // 8 → 9 → 10 → 11 (raw)

      const values = firstEx(id).ramp.map((w) => w.intensity?.value ?? 8);
      expect(Math.max(...values)).toBe(10);
    });

    it('clamps a manual intensity value to the mode ceiling', () => {
      const id = store.addBlock();
      store.addExercise(id, 1, true); // percent
      const ex = firstEx(id);

      store.setExerciseIntensityValue(id, 1, ex.id, 130);
      expect(firstEx(id).sets[0].intensity.value).toBe(100);
    });

    it('clamps values when switching to a stricter mode', () => {
      const id = store.addBlock();
      store.addExercise(id, 1, true); // percent, base 70
      const ex = firstEx(id);

      store.setExerciseIntensityMode(id, 1, ex.id, 'rpe'); // 70 → capped to 10
      expect(firstEx(id).sets[0].intensity.value).toBe(10);
    });
  });
});
