import { describe, it, expect } from 'vitest';
import { circlePoints, linePoints, starLines } from '../src/pixels';

describe('circlePoints', () => {
  it('lies on the circle, once per pixel, all the way round', () => {
    const pts = circlePoints(50, 40, 12);
    expect(new Set(pts.map((p) => `${p.x},${p.y}`)).size).toBe(pts.length);
    for (const p of pts) expect(Math.abs(Math.hypot(p.x - 50, p.y - 40) - 12)).toBeLessThan(0.8);
    expect(pts.some((p) => p.x === 62 && p.y === 40)).toBe(true);
    expect(pts.some((p) => p.x === 38 && p.y === 40)).toBe(true);
    expect(pts.some((p) => p.x === 50 && p.y === 52)).toBe(true);
    expect(pts.some((p) => p.x === 50 && p.y === 28)).toBe(true);
    // Close to 2 pi r pixels, no gaps: every pixel has a neighbour.
    expect(pts.length).toBeGreaterThan(60);
    for (const p of pts) expect(pts.some((q) => q !== p && Math.abs(q.x - p.x) <= 1 && Math.abs(q.y - p.y) <= 1)).toBe(true);
  });
});

describe('linePoints', () => {
  it('includes both ends and never jumps more than one pixel', () => {
    for (const [x0, y0, x1, y1] of [[0, 0, 10, 3], [5, 5, 5, 20], [30, 2, 4, 2], [3, 9, 18, 30], [12, 12, 12, 12]]) {
      const pts = linePoints(x0, y0, x1, y1);
      expect(pts[0]).toEqual({ x: x0, y: y0 });
      expect(pts[pts.length - 1]).toEqual({ x: x1, y: y1 });
      for (let i = 1; i < pts.length; i++) {
        expect(Math.abs(pts[i].x - pts[i - 1].x)).toBeLessThanOrEqual(1);
        expect(Math.abs(pts[i].y - pts[i - 1].y)).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('starLines', () => {
  it('draws five lines between points on the circle, one pointing up', () => {
    const lines = starLines(100, 100, 30);
    expect(lines).toHaveLength(5);
    expect(lines[0][0].x).toBeCloseTo(100, 6);
    expect(lines[0][0].y).toBeCloseTo(70, 6);
    for (const [a, b] of lines) {
      expect(Math.hypot(a.x - 100, a.y - 100)).toBeCloseTo(30, 6);
      expect(Math.hypot(b.x - 100, b.y - 100)).toBeCloseTo(30, 6);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(2 * 30 * Math.sin((2 * Math.PI) / 5), 6);
    }
  });
});
