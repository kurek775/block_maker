/** The linear block-building flow, shared by every block sub-page's step-nav. */
export const BLOCK_STEPS = ['Setup', 'Week 1', 'Block', 'Export'] as const;

/** Route segment under `/block/:id/` for each step in {@link BLOCK_STEPS}. */
export const BLOCK_STEP_PATHS = ['setup', 'week', 'view', 'export'] as const;
