# Block Maker — Implementation Plan

Companion to [`design.md`](./design.md). That doc = *what & why*. This doc = *how & in what order*.

Status: **ready to scaffold.** All blocking design decisions are made.

---

## 0. Locked decisions (recap)

- 🟢 Standalone **Angular SPA**, static-hosted, **localStorage** only, no backend.
- 🟢 **UI stack: Angular Material + Angular CDK + Tailwind**, wrapped in an internal
  `ui` component library. Material/CDK for controls, drag-drop, overlays, a11y; Tailwind
  for layout/spacing; **the app imports only from `@bm/ui`, never Material directly.**
- 🟢 **Light/dark mode** via Material theming + a `ThemeService` (persisted choice,
  defaults to `prefers-color-scheme`).
- 🟢 **Blocks do NOT chain** — each block is independent.
- 🟢 **"Intelligent flow" = the template-week-1 → ramp → generated-weeks mechanism we
  already have.** No AI, no auto-coaching. The intelligence *is* "design one week + per-day
  ramps, everything generates."
- 🟢 **Intensity: pick one mode per exercise** (`%1RM` / `RPE` / `kg`), type a number, no
  conversion.
- 🟢 **Metrics:** total sets + tonnage (avg-intensity / ACWR optional later).
- 🟢 **Export:** `.xlsx`, one block per sheet (SheetJS).

---

## 1. Tech stack

| Concern | Choice | Notes |
|--------|--------|------|
| Framework | **Angular (latest, 20+)**, standalone components, **signals** | no NgModules |
| UI controls | **Angular Material + CDK** | tables, dialogs, menus, drag-drop, overlay, a11y |
| Styling/layout | **Tailwind CSS** | utilities for layout; Material handles controls |
| Component library | internal Angular library **`@bm/ui`** | owned design system; wraps Material |
| State | **Angular signals** + a signal-based store service | persisted to localStorage |
| Persistence | **localStorage** (JSON), debounced autosave | + manual JSON import/export |
| Excel export | **`exceljs`** | one worksheet per block; styled (SheetJS free can't) |
| Routing | Angular Router | step-based flow (§5) |
| Lint/format | ESLint + Prettier | |
| Tests | **Vitest** via `@angular/build:unit-test` (built-in, no Karma) | metrics & ramp logic are pure → easy to test |
| Deploy | static host (Cloudflare Pages / Netlify / Vercel) | `ng build` → `dist/` |

---

## 2. Workspace structure

Single Angular CLI workspace with **two projects**: the app and the reusable library.

```
block_maker/
├── angular.json
├── tailwind.config.js
├── projects/
│   ├── ui/                     # @bm/ui — reusable component library
│   │   └── src/lib/
│   │       ├── button/         # bm-button (wraps mat-button + tokens)
│   │       ├── card/           # bm-card
│   │       ├── number-field/   # bm-number-field (intensity/reps inputs)
│   │       ├── select/         # bm-select (intensity mode picker)
│   │       ├── tabs/           # bm-tabs (weeks / blocks)
│   │       ├── stat/           # bm-stat (a metric tile: label + value)
│   │       ├── theme-toggle/   # light/dark switch
│   │       └── tokens/         # design tokens (spacing, color, radius)
│   └── app/                    # the actual application
│       └── src/app/
│           ├── data/           # JSON exercise catalog (DB-ready source of truth)
│           │   ├── lifts.json         # main lifts + variants (Squat/Bench/Deadlift)
│           │   └── accessories.json   # accessories grouped by category
│           ├── domain/         # pure TS: models + logic (NO Angular deps)
│           │   ├── models.ts          # Project, Block, Day, Exercise, ...
│           │   ├── catalog.ts         # loads data/*.json → typed lifts/variants/accessories
│           │   ├── ramp.ts            # generate weeks from template + ramps
│           │   ├── metrics.ts         # sets, tonnage (pure functions)
│           │   └── export-xlsx.ts     # Project -> workbook
│           ├── state/
│           │   ├── project.store.ts   # signal store + localStorage sync
│           │   └── theme.service.ts
│           ├── features/
│           │   ├── home/              # "how many blocks" + project list
│           │   ├── block-setup/       # X weeks, Y days
│           │   ├── week-designer/     # design Week 1 template + ramps
│           │   ├── block-view/        # generated weeks grid + metrics + edit
│           │   └── export/            # export screen / button
│           └── app.routes.ts
```

**Why split `domain/` out:** ramp generation and metrics are pure functions over plain
data — no Angular, no signals. That makes them trivially unit-testable and reusable
(including by a future host app, per design §9). The store/UI layers wrap them.

---

## 3. Domain layer (the spine — build first)

Lift the model from `design.md §4`, finalized for pick-one-mode:

```ts
// models.ts
export type IntensityMode = 'percent' | 'rpe' | 'absolute';
export interface Intensity { mode: IntensityMode; value: number; }
export interface SetPrescription { reps: number; intensity: Intensity; }

export interface WeekOverride {     // per-week delta on the template (ramp OR manual edit)
  intensity?: Intensity;
  sets?: number;
  reps?: number;
  note?: string;
}
export interface Exercise {
  id: string;
  name: string;
  isMain: boolean;
  oneRepMax?: number;               // optional; only enables kg/tonnage for %1RM mode
  sets: SetPrescription[];          // the Week-1 prescription
  ramp: WeekOverride[];             // length === block.weeks; [0] usually empty (= template)
}
export interface Day { index: number; label?: string; exercises: Exercise[]; }
export interface Block {
  id: string; name: string;
  weeks: number;                    // X
  trainingDays: number;             // Y (1..7)
  templateWeek: Day[];
}
export interface Project { id: string; name: string; blocks: Block[]; schemaVersion: number; }
```

Pure functions to implement & unit-test:
- `generateWeek(block, weekIndex): Day[]` — template + that week's overrides.
- `expandBlock(block): Day[][]` — all weeks materialized for display/export.
- `weekMetrics(days): { totalSets, tonnage }` and `blockMetrics(block)`.
- `tonnageForSet(set, oneRepMax?)` — kg direct in absolute mode; `%×1RM` in percent mode;
  `null` in RPE mode.

🟢 **Ramp == manual edit == the same `WeekOverride` mechanism.** Auto-fill helpers
("+2.5%/wk", "RPE 7→8→9", wave) just *populate* `ramp[]`; every cell stays editable after.

---

## 4. State & persistence

- `ProjectStore` — a signal-based store holding the current `Project`, with computed
  signals for derived views (expanded weeks, metrics).
- **Autosave:** an `effect()` serializes the project to `localStorage` (debounced ~500ms).
- **Load on boot;** if absent, seed an empty project.
- **Safety net (design §8 #5):** "Export project as JSON" / "Import JSON" buttons so data
  survives browser/device changes. `schemaVersion` enables future migrations.
- 🟡 Multiple saved projects (list on Home) — easy to add; localStorage key per project.

---

## 5. App flow / routes

Mirrors `design.md §2`. Linear but revisitable; the router IS the "intelligent flow."

| Route | Screen | Does |
|-------|--------|------|
| `/` | **Home** | name project, "how many blocks?", list/open existing |
| `/block/:id/setup` | **Block setup** | X weeks, Y training days |
| `/block/:id/week` | **Week designer** | build Week-1 template per day; add lifts/accessories; set sets×reps×intensity; **define each exercise's ramp grid** |
| `/block/:id/view` | **Block view** | generated weeks (tabs/grid), live metrics, manual cell edits |
| `/block/:id/export` | **Export** | preview counts, download `.xlsx` |

---

## 6. `@bm/ui` library — what goes in it

Small, owned, themed wrappers + presentational pieces. The app never touches Material
directly, so a future restyle/library-swap is localized here.

- `bm-button`, `bm-icon-button`, `bm-card`, `bm-tabs`, `bm-dialog`
- `bm-number-field` (reps / load, with min/max + stepper)
- `bm-intensity-input` (mode select + value, the core editing atom)
- `bm-stat` (metric tile), `bm-stat-row`
- `bm-theme-toggle`, design `tokens/` (spacing, radius, color, typography)
- 🟡 `bm-editable-grid` — the week/day table; built on Material table + CDK drag-drop.

---

## 7. Theming (light/dark)

- Define a Material theme with light + dark palettes; expose colors as CSS custom
  properties so Tailwind + `@bm/ui` read the same tokens.
- `ThemeService`: signal `theme: 'light' | 'dark' | 'system'`, persisted to localStorage,
  defaults to `system` (`prefers-color-scheme`). Toggles a `.dark` class on `<html>`.
- Tailwind `darkMode: 'class'` so utilities follow the same switch.

---

## 8. Export (xlsx)

- `export-xlsx.ts` (pure): `Project → sheet rows`, **one worksheet per block**. Rows carry
  a `kind` (`title`/`header`/`set`/`weekTotal`/…) and a per-day `band`, never styles.
- `xlsx-writer.ts` (lazy, the only `exceljs` importer): turns those kinds into formatting —
  brand header band, day banding, total rows, frozen/filterable header, number formats,
  print setup. Returns a buffer; the DOM save goes through `state/download.ts`.
- Layout per sheet: title + summary line; weeks down the page; for each day, its exercises
  with sets×reps×intensity; a per-week total row, then a block total.
- Partial tonnage (sets with no derivable kg) prints as `12,345+` with a footnote.
- 🟡 Live Excel formulas = later; the export ships values.

---

## 9. Milestones

> Each milestone is independently demoable. Domain-first so logic is proven before UI.

**M0 — Scaffold ✅ DONE**
- Node bumped to **24.17.0 LTS** (winget) so we run **Angular 22** (latest, no legacy).
- Workspace scaffolded: app at root `src/`, library at `projects/ui` (import specifier
  `ui`; can rename to `@bm/ui` later).
- **Angular Material + CDK** added (azure-blue M3 theme), `provideAnimationsAsync()` wired.
- **Tailwind v4** via `@tailwindcss/postcss` in its own `src/tailwind.css` (kept out of the
  Sass pipeline); class-based dark mode (`@custom-variant dark`).
- **`ThemeService`** drives light/dark by toggling `.dark` on `<html>` — flips Material
  (`color-scheme`) and Tailwind (`dark:`) together; persisted; defaults to system.
- App shell replaces the default splash (Material toolbar + working theme toggle + Tailwind).
- **ESLint** flat config (`eslint .`) — clean. **Prettier** present. Build + Vitest green.
- ⏳ Deploy "hello" to host = deferred (needs your host account); local prod build proves
  the pipeline.

**M1 — Domain layer ✅ DONE**
- `src/app/domain/models.ts` — `Project/Block/Day/Exercise/SetPrescription/WeekOverride/
  Intensity`, `SCHEMA_VERSION`, `formatIntensity()`.
- `src/app/domain/ramp.ts` — `resolveSets`, `generateWeek`, `expandBlock` (template +
  per-week overrides → materialized weeks; resize repeats last set; no template aliasing).
- `src/app/domain/metrics.ts` — `tonnageForSet`, `weekMetrics`, `blockMetrics` (sets +
  tonnage, with a `tonnageComplete` flag when a load isn't derivable).
- **18 unit tests, all green.** Pure TS, zero Angular deps.

**M2 — State + Home + Block setup ✅ DONE**
- `state/project.store.ts` — signal `ProjectStore`: load/seed, debounced localStorage
  autosave, `addBlock/updateBlock/setBlock{Name,Weeks,Days}/removeBlock`, day-resize on
  day-count change, clamping, and JSON `exportJson/importJson` (cross-device backup).
- Routing: lazy routes `/`, `/block/:id/setup`, `/block/:id/week` with
  `withComponentInputBinding()` (route `:id` → `input.required<string>()`).
- App shell trimmed to toolbar + `<router-outlet>`.
- **Home** (`features/home`) — project name, blocks grid (open/delete, weeks·days·sets),
  add-block, JSON export/import buttons.
- **Block setup** (`features/block-setup`) — name + week/day steppers (clamped), continue.
- **Week designer stub** (`features/week-designer`) — keeps the flow navigable until M3.
- 7-test `ProjectStore` spec. **All 24 tests green**; lint + build clean.
- Note: feature screens use Material directly for now; `@bm/ui` wrappers come in M3/M6.

**M3 — Week designer ✅ DONE** ⭐ the meat
- `features/week-designer` — Material tab per training day; add main-lift / accessory.
- `exercise-editor` sub-component per exercise: name, Main/Accessory tag, delete, sets &
  reps steppers (`bm-number-stepper`), intensity-mode select (%1RM / RPE / kg), optional
  1RM (shown for %1RM), and the **per-week ramp grid** with an **"Auto-fill +x/wk" linear
  helper**. Week-1 cell edits the base; later cells write `WeekOverride` intensity.
- Store gained the full exercise/ramp mutation set (`addExercise`, `setExercise*`,
  `setRampIntensityValue`, `applyLinearRamp`, …).

**M4 — Block view + metrics + manual edit ✅ DONE**
- `features/block-view` — `expandBlock` renders every generated week as a table; block-level
  `bm-stat` tiles (weeks / sets / tonnage, with "some sets have no load" hint) and per-week
  set/tonnage line. **Inline intensity editing writes overrides** (same `ramp[]` path).

**M5 — Export ✅ DONE**
- `domain/export-xlsx.ts` (pure rows) + `domain/xlsx-writer.ts` (styling, `projectToXlsxFile`):
  one sheet per block, header + per-week/block totals, sanitized/deduped sheet names.
  `exceljs` lazy-loads only on the export route. `features/export-view` screen. 13 unit tests.

**M6 — Theming + `@bm/ui` ✅ (core done)**
- `@bm/ui` library now ships `bm-number-stepper` + `bm-stat` (theme-aware via Material
  system vars, no Tailwind dependency), reused across setup/designer/view.
- Light/dark toggle working app-wide; page `<title>`/meta set. Further visual polish 🟡.

**M7 — Ship ⏳ (deferred — needs your host account)**
Init git, push, connect static host (Cloudflare Pages / Netlify / Vercel), point domain,
optional analytics. The app is otherwise ready: `ng build` → static `dist/block-maker`.

_Status: **runs end-to-end locally** — 28 unit tests, lint clean, prod build clean._

---

## 10. Out of scope for v1 (parked)

- Block chaining (decided out).
- Drag-drop reordering — table edit first, CDK drag-drop in M6+ if time.
- Avg-intensity / ACWR metrics, RPE↔%1RM conversion, INOL/Stress Index (all dropped).
- Accounts / cloud sync / sharing.
- Pluggable-into-host-apps mode (design §9) — but the `domain/` + `Project` JSON keep the
  door open.

---

## 11. First action

Scaffold **M0**, then implement and unit-test the **M1 domain layer** before any real UI —
ramp generation + metrics are the parts most worth proving early.
