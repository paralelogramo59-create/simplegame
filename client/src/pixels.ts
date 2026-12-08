/** Whole-pixel shapes for drawing a ritual circle or a star without the soft edges of a vector line. */

export interface Pt { x: number; y: number }

/** The pixels of a one-pixel circle of radius `r` round (cx, cy), each once. */
export function circlePoints(cx: number, cy: number, r: number): Pt[] {
  const seen = new Set<string>();
  const out: Pt[] = [];
  const add = (x: number, y: number) => {
    const key = `${x},${y}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ x, y });
  };
  let x = r, y = 0, err = 1 - r;
  while (x >= y) {
    for (const [dx, dy] of [[x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y]]) add(Math.round(cx) + dx, Math.round(cy) + dy);
    y++;
    if (err < 0) err += 2 * y + 1;
    else { x--; err += 2 * (y - x) + 1; }
  }
  return out;
}

/** The pixels of a straight line from one point to another, ends included (Bresenham). */
export function linePoints(x0: number, y0: number, x1: number, y1: number): Pt[] {
  let x = Math.round(x0), y = Math.round(y0);
  const ex = Math.round(x1), ey = Math.round(y1);
  const dx = Math.abs(ex - x), dy = -Math.abs(ey - y), sx = x < ex ? 1 : -1, sy = y < ey ? 1 : -1;
  let err = dx + dy;
  const out: Pt[] = [];
  for (;;) {
    out.push({ x, y });
    if (x === ex && y === ey) return out;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

/** The corners of a five-pointed star's lines: every second one of five points round a circle, point up. */
export function starLines(cx: number, cy: number, r: number): [Pt, Pt][] {
  const at = (k: number): Pt => ({ x: cx + Math.cos(-Math.PI / 2 + (k * 2 * Math.PI) / 5) * r, y: cy + Math.sin(-Math.PI / 2 + (k * 2 * Math.PI) / 5) * r });
  return [0, 1, 2, 3, 4].map((k) => [at(k), at((k + 2) % 5)]);
}
