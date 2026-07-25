/** The linear block-building flow, shared by every block sub-page's step-nav. */
export const BLOCK_STEPS = ['Setup', 'Week 1', 'Block', 'Export'] as const;

/** Route segment under `/block/:id/` for each step in {@link BLOCK_STEPS}. */
export const BLOCK_STEP_PATHS = ['setup', 'week', 'view', 'export'] as const;

/** Index into {@link BLOCK_STEPS}, so callers name the step instead of a segment. */
export const enum BlockStep {
  Setup = 0,
  Week = 1,
  View = 2,
  Export = 3,
}

/** Router link to one step of a block, e.g. `blockStepLink(id, BlockStep.View)`. */
export function blockStepLink(id: string, step: number): (string | number)[] {
  return ['/block', id, BLOCK_STEP_PATHS[step] ?? BLOCK_STEP_PATHS[0]];
}
