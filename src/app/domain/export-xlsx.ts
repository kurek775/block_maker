/**
 * Excel export, sheet *content* only: one sheet per block, listing every week's
 * days, exercises and sets with per-week and block totals. Pure — no `exceljs`,
 * no DOM, so it stays cheap to import and to test. Rows carry a `kind` (and a
 * day `band`) instead of formatting, so `xlsx-writer.ts` owns every style
 * decision and this module stays a data transform.
 */

import { Block, Project, exerciseDisplayName, formatIntensity } from './models';
import { expandBlock } from './ramp';
import { ExerciseTonnage, computeDayRefs, exerciseTonnage } from './load';
import { totalOf } from './metrics';

export type CellValue = string | number | null;

/** What a row *is*, which is what the writer styles it by. */
export type RowKind =
  | 'title'
  | 'subtitle'
  | 'header'
  | 'set'
  | 'weekTotal'
  | 'blockTotal'
  | 'note'
  | 'blank';

export interface SheetRow {
  kind: RowKind;
  cells: CellValue[];
  /** Alternates 0/1 per training day so the writer can band each day. */
  band?: 0 | 1;
  /** Top set of the day — the writer emphasizes it. */
  topSet?: boolean;
  /** Tonnage here is a partial sum: some sets had no derivable load. */
  partialTonnage?: boolean;
}

/** A column's header, its width in characters, and how its cells read. */
export interface ColumnSpec {
  header: string;
  width: number;
  align: 'left' | 'center' | 'right';
  /** Excel number format; absent for text columns. */
  numFmt?: string;
}

export const COLUMNS: readonly ColumnSpec[] = [
  { header: 'Week', width: 7, align: 'center', numFmt: '0' },
  { header: 'Day', width: 14, align: 'left' },
  { header: 'Exercise', width: 32, align: 'left' },
  { header: 'Sets', width: 7, align: 'center', numFmt: '0' },
  { header: 'Reps', width: 7, align: 'center', numFmt: '0' },
  { header: 'Intensity', width: 12, align: 'center' },
  { header: 'Tonnage (kg)', width: 14, align: 'right', numFmt: '#,##0' },
];

/** One block's worksheet: a sheet name plus its rows. */
export interface Sheet {
  name: string;
  rows: SheetRow[];
}

/** Excel forbids \ / ? * [ ] : in sheet names and caps length at 31. */
function sanitizeSheetName(name: string, fallback: string): string {
  const cleaned = (name || fallback).replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31);
  return cleaned || fallback;
}

/** Pad a row out to the full column count so every cell gets styled. */
function row(kind: RowKind, cells: CellValue[], extra: Partial<SheetRow> = {}): SheetRow {
  const padded = [...cells];
  while (padded.length < COLUMNS.length) padded.push(null);
  return { kind, cells: padded, ...extra };
}

function summaryLine(block: Block, sets: number, tonnage: number, complete: boolean): string {
  const parts = [
    `${block.weeks} ${block.weeks === 1 ? 'week' : 'weeks'}`,
    `${block.trainingDays} ${block.trainingDays === 1 ? 'day' : 'days'}/week`,
    `${sets} sets`,
  ];
  if (tonnage > 0) {
    parts.push(`${Math.round(tonnage).toLocaleString('en-US')} kg${complete ? '' : '+'} total`);
  }
  return parts.join('  ·  ');
}

function buildBlockRows(block: Block): SheetRow[] {
  const body: SheetRow[] = [];
  const weekTotals: ExerciseTonnage[] = [];

  expandBlock(block).forEach((days, wi) => {
    // Accumulate the week summary from the same walk that fills the rows.
    const parts: ExerciseTonnage[] = [];
    let band: 0 | 1 = 0;
    for (const day of days) {
      const refs = computeDayRefs(day);
      for (const ex of day.exercises) {
        const t = exerciseTonnage(ex, refs);
        parts.push(t);
        const first = ex.sets[0];
        body.push(
          row(
            'set',
            [
              wi + 1,
              day.label ?? `Day ${day.index}`,
              (ex.isTopSet ? 'TOP · ' : '') + exerciseDisplayName(ex),
              ex.sets.length,
              first ? first.reps : null,
              first ? formatIntensity(first.intensity) : null,
              t.hasLoad ? Math.round(t.tonnage) : null,
            ],
            { band, topSet: ex.isTopSet, partialTonnage: t.hasLoad && !t.tonnageComplete },
          ),
        );
      }
      band = band === 0 ? 1 : 0; // next day gets the other band
    }

    const m = totalOf(parts);
    weekTotals.push({ ...m, hasLoad: m.tonnage > 0 });
    body.push(totalRow('weekTotal', `Week ${wi + 1} total`, m));
    body.push(row('blank', []));
  });

  const total = totalOf(weekTotals);
  const rows = [
    row('title', [block.name]),
    row('subtitle', [summaryLine(block, total.totalSets, total.tonnage, total.tonnageComplete)]),
    row('blank', []),
    row(
      'header',
      COLUMNS.map((c) => c.header),
    ),
    ...body,
    totalRow('blockTotal', 'Block total', total),
  ];
  if (total.tonnage > 0 && !total.tonnageComplete) {
    rows.push(row('note', [`+  partial sum — ${INCOMPLETE_NOTE}`]));
  }
  return rows;
}

const INCOMPLETE_NOTE = 'some sets have no derivable kg (no 1RM set) and are not counted';

/** A totals row: label in the Day column, sets and tonnage under their own. */
function totalRow(
  kind: 'weekTotal' | 'blockTotal',
  label: string,
  m: { totalSets: number; tonnage: number; tonnageComplete: boolean },
): SheetRow {
  // Show a partial tonnage rather than nothing — flagged, so it can't mislead.
  const tonnage = m.tonnage > 0 ? Math.round(m.tonnage) : null;
  return row(kind, [null, label, null, m.totalSets, null, null, tonnage], {
    partialTonnage: tonnage != null && !m.tonnageComplete,
  });
}

/** Every block as a uniquely-named sheet (Excel names must not collide). */
export function projectToSheets(project: Project): Sheet[] {
  if (project.blocks.length === 0) {
    return [
      {
        name: 'Empty',
        rows: [row('title', ['No blocks yet']), row('subtitle', ['Add a block, then export again.'])],
      },
    ];
  }

  const used = new Set<string>();
  return project.blocks.map((block, i) => {
    const base = sanitizeSheetName(block.name, `Block ${i + 1}`);
    let name = base;
    let k = 2;
    while (used.has(name.toLowerCase())) {
      name = `${base.slice(0, 28)} ${k++}`;
    }
    used.add(name.toLowerCase());
    return { name, rows: buildBlockRows(block) };
  });
}

/** Filename for the downloaded workbook. */
export function xlsxFilename(project: Project): string {
  return `${(project.name || 'block-maker').replace(/[^\w.-]+/g, '_')}.xlsx`;
}
