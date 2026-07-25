/**
 * The only module that touches `exceljs` — kept separate and imported
 * dynamically on the download click, so visiting the Export page stays cheap.
 * Sheet *content* is built by the pure `export-xlsx.ts`; everything here is
 * presentation: brand-matched header band, per-day row banding, totals, a
 * frozen pane, filter, number formats and print setup.
 */

import { Workbook } from 'exceljs';
import type { Border, Cell, Row, Worksheet } from 'exceljs';
import { Project } from './models';
import { COLUMNS, Sheet, SheetRow, projectToSheets, xlsxFilename } from './export-xlsx';

// "Iron & Energy" palette, mirroring the app's orange-led Material theme.
const INK = 'FF1C1917'; // stone-900 — body text
const MUTED = 'FF78716C'; // stone-500 — subtitles
const BRAND = 'FFC2410C'; // orange-700 — header band, rules
const BRAND_DEEP = 'FF7C2D12'; // orange-900 — titles, totals text
const WEEK_FILL = 'FFFFEDD5'; // orange-100 — week total rows
const BLOCK_FILL = 'FFFFE0C2'; // orange-200 — the block total row
const BAND_FILL = 'FFFDF6F1'; // faint warm tint — alternating day bands
const GRID = 'FFEDE9E6'; // hairline between rows

const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const PRINT_MARGINS = { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 };

function solid(argb: string): Cell['fill'] {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function hairline(argb: string): Border {
  return { style: 'thin', color: { argb } };
}

function eachCell(row: Row, fn: (cell: Cell, index: number) => void): void {
  for (let i = 1; i <= COLUMNS.length; i++) fn(row.getCell(i), i - 1);
}

/** Alignment + number format per column, for rows that hold table data. */
function applyColumnStyles(row: Row, spec: SheetRow): void {
  eachCell(row, (cell, i) => {
    const col = COLUMNS[i];
    cell.alignment = { horizontal: col.align, vertical: 'middle' };
    if (col.numFmt) cell.numFmt = col.numFmt;
  });
  // A partial tonnage stays a number, but prints as "12,345+" — see the note
  // row at the foot of the sheet.
  if (spec.partialTonnage) row.getCell(COLUMNS.length).numFmt = '#,##0"+"';
}

function styleRow(ws: Worksheet, row: Row, spec: SheetRow): void {
  switch (spec.kind) {
    case 'title':
      ws.mergeCells(row.number, 1, row.number, COLUMNS.length);
      row.height = 26;
      row.getCell(1).font = { bold: true, size: 16, color: { argb: BRAND_DEEP } };
      row.getCell(1).alignment = { vertical: 'middle' };
      break;

    case 'subtitle':
      ws.mergeCells(row.number, 1, row.number, COLUMNS.length);
      row.height = 16;
      row.getCell(1).font = { size: 10, color: { argb: MUTED } };
      break;

    case 'header':
      row.height = 24;
      eachCell(row, (cell, i) => {
        cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
        cell.fill = solid(BRAND);
        cell.border = { bottom: { style: 'medium', color: { argb: BRAND_DEEP } } };
        cell.alignment = { horizontal: COLUMNS[i].align, vertical: 'middle', wrapText: true };
      });
      break;

    case 'set':
      row.height = 18;
      applyColumnStyles(row, spec);
      eachCell(row, (cell) => {
        cell.font = { size: 11, color: { argb: INK } };
        cell.border = { bottom: hairline(GRID) };
        if (spec.band === 1) cell.fill = solid(BAND_FILL);
      });
      // The top set is the anchor of the day — let it carry the eye.
      if (spec.topSet) row.getCell(3).font = { size: 11, bold: true, color: { argb: BRAND_DEEP } };
      break;

    case 'weekTotal':
    case 'blockTotal': {
      const isBlock = spec.kind === 'blockTotal';
      row.height = isBlock ? 22 : 19;
      applyColumnStyles(row, spec);
      eachCell(row, (cell) => {
        cell.font = { bold: true, size: isBlock ? 12 : 11, color: { argb: BRAND_DEEP } };
        cell.fill = solid(isBlock ? BLOCK_FILL : WEEK_FILL);
        cell.border = isBlock
          ? {
              top: { style: 'medium', color: { argb: BRAND } },
              bottom: { style: 'double', color: { argb: BRAND } },
            }
          : { top: hairline(BRAND) };
      });
      break;
    }

    case 'note':
      ws.mergeCells(row.number, 1, row.number, COLUMNS.length);
      row.height = 16;
      row.getCell(1).font = { size: 9, italic: true, color: { argb: MUTED } };
      row.getCell(1).alignment = { vertical: 'middle' };
      break;

    case 'blank':
      row.height = 7;
      break;
  }
}

function buildSheet(wb: Workbook, sheet: Sheet): void {
  const ws = wb.addWorksheet(sheet.name, {
    views: [{ showGridLines: false }],
    pageSetup: { fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: PRINT_MARGINS },
  });
  ws.columns = COLUMNS.map((col) => ({ width: col.width }));

  let headerRow = 0;
  let lastTableRow = 0; // the filter must not reach into the merged note row
  for (const spec of sheet.rows) {
    const row = ws.addRow(spec.cells.map((v) => v ?? undefined));
    if (spec.kind === 'header') headerRow = row.number;
    if (spec.kind !== 'note' && spec.kind !== 'blank') lastTableRow = row.number;
    styleRow(ws, row, spec);
  }

  if (headerRow) {
    // Keep the header visible while scrolling, filterable, and repeated on
    // every printed page.
    ws.views = [{ state: 'frozen', ySplit: headerRow, showGridLines: false }];
    ws.autoFilter = {
      from: { row: headerRow, column: 1 },
      to: { row: lastTableRow, column: COLUMNS.length },
    };
    ws.pageSetup.printTitlesRow = `${headerRow}:${headerRow}`;
  }
}

export function projectToWorkbook(project: Project): Workbook {
  const wb = new Workbook();
  wb.creator = 'Block Maker';
  wb.lastModifiedBy = 'Block Maker';
  wb.title = project.name || 'Block Maker';
  for (const sheet of projectToSheets(project)) buildSheet(wb, sheet);
  return wb;
}

/**
 * The finished workbook as a savable payload — everything the caller needs to
 * hand to `downloadBlob`, so this module stays DOM-free like the rest of
 * `domain/`.
 */
export async function projectToXlsxFile(
  project: Project,
): Promise<{ data: ArrayBuffer; filename: string; type: string }> {
  return {
    data: await projectToWorkbook(project).xlsx.writeBuffer(),
    filename: xlsxFilename(project),
    type: MIME,
  };
}
