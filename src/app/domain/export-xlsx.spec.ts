import type { Worksheet } from 'exceljs';
import { Block, Project } from './models';
import { COLUMNS, projectToSheets } from './export-xlsx';
import { projectToWorkbook } from './xlsx-writer';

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

/** Every cell value in a sheet, flattened — for "does it contain X" assertions. */
function textOf(ws: Worksheet): string {
  const out: string[] = [];
  ws.eachRow((row) => row.eachCell((cell) => out.push(String(cell.value ?? ''))));
  return out.join('|');
}

/** Row number of the total row labelled `label` (totals label in column B). */
function rowLabelled(ws: Worksheet, label: string): number {
  let found = 0;
  ws.eachRow((row) => {
    if (row.getCell(2).value === label) found = row.number;
  });
  return found;
}

describe('projectToSheets', () => {
  it('labels rows by kind so the writer can style them', () => {
    const [sheet] = projectToSheets(project(block('a', 'A')));
    const kinds = sheet.rows.map((r) => r.kind);
    expect(kinds.slice(0, 4)).toEqual(['title', 'subtitle', 'blank', 'header']);
    expect(kinds).toContain('set');
    expect(kinds).toContain('weekTotal');
    expect(kinds.at(-1)).toBe('blockTotal');
  });

  it('pads every row to the column count', () => {
    const [sheet] = projectToSheets(project(block('a', 'A')));
    for (const row of sheet.rows) expect(row.cells).toHaveLength(COLUMNS.length);
  });

  it('bands rows per training day', () => {
    const [sheet] = projectToSheets(project(block('a', 'A')));
    const sets = sheet.rows.filter((r) => r.kind === 'set');
    expect(sets.length).toBeGreaterThan(0);
    expect(sets.every((r) => r.band === 0)).toBe(true); // one day/week → one band
  });

  it('summarizes the block under the title', () => {
    const [sheet] = projectToSheets(project(block('a', 'A')));
    const subtitle = String(sheet.rows[1].cells[0]);
    expect(subtitle).toContain('2 weeks');
    expect(subtitle).toContain('1 day/week'); // singular for a one-day week
    expect(subtitle).toContain('4 sets'); // 2 weeks × 2 sets
  });
});

describe('projectToWorkbook', () => {
  it('creates one sheet per block, named after the block', () => {
    const wb = projectToWorkbook(project(block('a', 'Hypertrophy'), block('b', 'Peak')));
    expect(wb.worksheets.map((ws) => ws.name)).toEqual(['Hypertrophy', 'Peak']);
  });

  it('de-duplicates identical sheet names', () => {
    const wb = projectToWorkbook(project(block('a', 'Block'), block('b', 'Block')));
    const [first, second] = wb.worksheets.map((ws) => ws.name);
    expect(first).toBe('Block');
    expect(second).not.toBe('Block');
  });

  it('writes a header row, per-week totals and a block total', () => {
    const flat = textOf(projectToWorkbook(project(block('a', 'A'))).worksheets[0]);
    expect(flat).toContain('Tonnage (kg)');
    expect(flat).toContain('Squat');
    expect(flat).toContain('Week 1 total');
    expect(flat).toContain('Week 2 total');
    expect(flat).toContain('Block total');
  });

  it('formats the header band, freezes it and turns on the filter', () => {
    const ws = projectToWorkbook(project(block('a', 'A'))).worksheets[0];
    const header = ws.getRow(4);
    expect(header.getCell(1).value).toBe('Week');
    expect(header.getCell(1).font?.bold).toBe(true);
    expect(header.getCell(1).fill).toMatchObject({ pattern: 'solid' });
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 4 });
    expect(ws.autoFilter).toMatchObject({ from: { row: 4, column: 1 } });
  });

  it('writes tonnage as a formatted number, not text', () => {
    const ws = projectToWorkbook(project(block('a', 'A'))).worksheets[0];
    const cell = ws.getRow(5).getCell(7);
    expect(typeof cell.value).toBe('number');
    expect(cell.numFmt).toBe('#,##0');
  });

  it('emphasizes the total rows', () => {
    const ws = projectToWorkbook(project(block('a', 'A'))).worksheets[0];
    const total = ws.getRow(rowLabelled(ws, 'Week 1 total'));
    expect(total.getCell(4).value).toBe(2); // both sets counted
    expect(total.getCell(2).font?.bold).toBe(true);
    expect(total.getCell(2).fill).toMatchObject({ pattern: 'solid' });
  });

  it('sets a width on every column', () => {
    const ws = projectToWorkbook(project(block('a', 'A'))).worksheets[0];
    expect(ws.columns.map((c) => c.width)).toEqual(COLUMNS.map((c) => c.width));
  });

  it('produces a real xlsx package', async () => {
    const buffer = await projectToWorkbook(project(block('a', 'A'))).xlsx.writeBuffer();
    expect(buffer.byteLength).toBeGreaterThan(1000);
    // ZIP local file header — proof it is an actual OOXML package.
    expect([...new Uint8Array(buffer.slice(0, 2))]).toEqual([0x50, 0x4b]);
  });

  it('handles an empty project', () => {
    const wb = projectToWorkbook(project());
    expect(wb.worksheets.map((ws) => ws.name)).toEqual(['Empty']);
    expect(textOf(wb.worksheets[0])).toContain('No blocks yet');
  });
});
