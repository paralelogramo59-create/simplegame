import type { Phase } from '@simplegame/shared';

/** The room tiles (and the pit) that each phase redraws; the Porão uses the original names. */
const THEMED = new Set([
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `floor_${i}`),
  'wall_mid', 'wall_top_mid', 'wall_left', 'wall_right', 'wall_edge_left', 'wall_edge_right', 'hole',
]);

/** Every frame name a phase's atlas needs, e.g. `p2_floor_1`. */
export const THEMED_FRAMES = [...THEMED];

/** The atlas frame to draw for `frame` in `phase`: its themed version when it has one. */
export function themed(frame: string, phase: Phase): string {
  return phase > 1 && THEMED.has(frame) ? `p${phase}_${frame}` : frame;
}
