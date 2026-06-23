/**
 * Excel export: one worksheet per block. Each sheet lists every week's days,
 * exercises and sets, with per-week summary rows. Pure construction + a thin
 * browser download helper.
 */

import * as XLSX from 'xlsx';
import { Block, Project, exerciseDisplayName, formatIntensity } from './models';
import { expandBlock } from './ramp';
import { weekMetrics } from './metrics';
import { computeDayRefs, resolveLoadKg } from './load';

type Row = (string | number)[];

/** Excel forbids \ / ? * [ ] : in sheet names and caps length at 31. */
function sanitizeSheetName(name: string, fallback: string): string {
  const cleaned = (name || fallback).replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31);
  return cleaned || fallback;
}

function buildBlockRows(block: Block): Row[] {
  const rows: Row[] = [
    [block.name],
    [`${block.weeks} weeks · ${block.trainingDays} days/week`],
    [],
    ['Week', 'Day', 'Exercise', 'Sets', 'Reps', 'Intensity', 'Tonnage (kg)'],
  ];

  expandBlock(block).forEach((days, wi) => {
    for (const day of days) {
      const refs = computeDayRefs(day);
      for (const ex of day.exercises) {
        const first = ex.sets[0];
        let tonnage = 0;
        let hasTonnage = false;
        for (const s of ex.sets) {
          const load = resolveLoadKg(s, ex, refs);
          if (load != null) {
            tonnage += s.reps * load;
            hasTonnage = true;
          }
        }
        const label = (ex.isTopSet ? 'TOP · ' : '') + exerciseDisplayName(ex);
        rows.push([
          wi + 1,
          day.label ?? `Day ${day.index}`,
          label,
          ex.sets.length,
          first ? first.reps : '',
          first ? formatIntensity(first.intensity) : '',
          hasTonnage ? Math.round(tonnage) : '',
        ]);
      }
    }
    const m = weekMetrics(days);
    rows.push([
      `Week ${wi + 1} total`,
      '',
      '',
      m.totalSets,
      '',
      '',
      m.tonnageComplete ? Math.round(m.tonnage) : '',
    ]);
    rows.push([]);
  });

  return rows;
}

export function projectToWorkbook(project: Project): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  if (project.blocks.length === 0) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['No blocks yet']]), 'Empty');
    return wb;
  }

  const used = new Set<string>();
  project.blocks.forEach((block, i) => {
    const base = sanitizeSheetName(block.name, `Block ${i + 1}`);
    let name = base;
    let k = 2;
    while (used.has(name.toLowerCase())) {
      name = `${base.slice(0, 28)} ${k++}`;
    }
    used.add(name.toLowerCase());
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(buildBlockRows(block)), name);
  });

  return wb;
}

export function downloadProjectXlsx(project: Project): void {
  const filename = `${(project.name || 'block-maker').replace(/[^\w.-]+/g, '_')}.xlsx`;
  XLSX.writeFile(projectToWorkbook(project), filename);
}
