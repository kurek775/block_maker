import * as XLSX from 'xlsx';
import { Block, Project } from './models';
import { projectToWorkbook } from './export-xlsx';

function block(id: string, name: string): Block {
  return {
    id,
    name,
    weeks: 2,
    trainingDays: 1,
    templateWeek: [
      {
        index: 1,
        label: 'Day 1',
        exercises: [
          {
            id: 'squat',
            name: 'Squat',
            isMain: true,
            oneRepMax: 200,
            sets: [
              { reps: 5, intensity: { mode: 'percent', value: 75 } },
              { reps: 5, intensity: { mode: 'percent', value: 75 } },
            ],
            ramp: [{}, { intensity: { mode: 'percent', value: 80 } }],
          },
        ],
      },
    ],
  };
}

function project(...blocks: Block[]): Project {
  return { id: 'p', name: 'Test', blocks, schemaVersion: 1 };
}

describe('projectToWorkbook', () => {
  it('creates one sheet per block, named after the block', () => {
    const wb = projectToWorkbook(project(block('a', 'Hypertrophy'), block('b', 'Peak')));
    expect(wb.SheetNames).toEqual(['Hypertrophy', 'Peak']);
  });

  it('de-duplicates identical sheet names', () => {
    const wb = projectToWorkbook(project(block('a', 'Block'), block('b', 'Block')));
    expect(wb.SheetNames[0]).toBe('Block');
    expect(wb.SheetNames[1]).not.toBe('Block');
  });

  it('writes a header row and per-week totals', () => {
    const wb = projectToWorkbook(project(block('a', 'A')));
    const ws = wb.Sheets[wb.SheetNames[0]];
    const flat = JSON.stringify(XLSX.utils.sheet_to_json(ws, { header: 1 }));
    expect(flat).toContain('Tonnage (kg)');
    expect(flat).toContain('Squat');
    expect(flat).toContain('Week 1 total');
    expect(flat).toContain('Week 2 total');
  });

  it('handles an empty project', () => {
    const wb = projectToWorkbook(project());
    expect(wb.SheetNames).toEqual(['Empty']);
  });
});
