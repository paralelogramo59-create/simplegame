import { createRng } from '@simplegame/shared';

export type BeamKind = 'laser' | 'raio' | 'botijao' | 'blast';

/**
 * A lightning bolt from (x1, y1) to (x2, y2) as flat [x, y, ...] points: the two ends
 * exactly, with 4 to 6 bends in between pushed sideways up to 4 px. The same seed gives the
 * same bolt (both phones draw the same shape).
 */
export function boltPoints(x1: number, y1: number, x2: number, y2: number, seed: number): number[] {
  const rng = createRng(seed);
  const bends = 4 + Math.floor(rng() * 3);
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
  const pts = [x1, y1];
  for (let i = 1; i <= bends; i++) {
    const k = i / (bends + 1);
    const off = (rng() * 2 - 1) * 4;
    pts.push(x1 + (x2 - x1) * k + nx * off, y1 + (y2 - y1) * k + ny * off);
  }
  pts.push(x2, y2);
  return pts;
}

/** Colours (core and glow) and line width (world px) of each kind of beam. */
export function beamStyle(kind: BeamKind): { core: number; glow: number; width: number } {
  if (kind === 'laser') return { core: 0xfff0f0, glow: 0xff3030, width: 1 };
  if (kind === 'raio') return { core: 0xffffff, glow: 0x2f9dff, width: 1 };
  if (kind === 'botijao') return { core: 0xfff2a0, glow: 0xff7a1a, width: 6 };
  return { core: 0xffd060, glow: 0xff6a20, width: 2 };
}
