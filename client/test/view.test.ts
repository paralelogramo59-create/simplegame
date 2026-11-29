import { describe, it, expect } from 'vitest';
import { uiScroll, backdropTiles, VIEW_W, VIEW_H } from '../src/view';

describe('uiScroll', () => {
  it('keeps the 1024x576 design area centred on a wider or taller canvas', () => {
    expect(uiScroll(VIEW_W, VIEW_H)).toEqual({ x: 0, y: 0 });
    expect(uiScroll(1248, VIEW_H)).toEqual({ x: -112, y: 0 });
    expect(uiScroll(VIEW_W, 768)).toEqual({ x: 0, y: -96 });
  });
});

describe('backdropTiles', () => {
  const tiles = backdropTiles();
  const ROOM = { left: 8, top: 0, right: 248, bottom: 144 };
  it('never covers the room itself', () => {
    for (const t of tiles) {
      const inside = t.x >= ROOM.left && t.x < ROOM.right && t.y >= ROOM.top && t.y < ROOM.bottom;
      expect(inside).toBe(false);
    }
  });
  it('reaches far enough for very wide and very tall screens', () => {
    expect(Math.min(...tiles.map((t) => t.x))).toBeLessThanOrEqual(ROOM.left - 64);
    expect(Math.max(...tiles.map((t) => t.x)) + 16).toBeGreaterThanOrEqual(ROOM.right + 64);
    expect(Math.min(...tiles.map((t) => t.y))).toBeLessThanOrEqual(ROOM.top - 48);
    expect(Math.max(...tiles.map((t) => t.y)) + 16).toBeGreaterThanOrEqual(ROOM.bottom + 48);
  });
  it('lies on the room grid with no gaps next to the room', () => {
    for (const t of tiles) {
      expect(Math.abs((t.x - ROOM.left) % 16)).toBe(0);
      expect(Math.abs((t.y - ROOM.top) % 16)).toBe(0);
    }
    expect(tiles.some((t) => t.x === ROOM.left - 16 && t.y === 0)).toBe(true);
    expect(tiles.some((t) => t.x === ROOM.right && t.y === 0)).toBe(true);
  });
});

describe('orbScale', () => {
  it('draws a default shot (radius 2) at full orb size, online and in solo alike', async () => {
    const { orbScale } = await import('../src/view');
    expect(orbScale(2)).toBeCloseTo(1, 5);
    expect(orbScale(5)).toBeCloseTo(6.5 / 3.5, 5);
  });
});
