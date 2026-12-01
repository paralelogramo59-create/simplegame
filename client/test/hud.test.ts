import { describe, it, expect } from 'vitest';
import { createFloor, enterRoom } from '@simplegame/shared';
import { minimapAlpha, minimapCells } from '../src/hud';

describe('minimapCells', () => {
  it('shows the start room and its neighbours on a new floor', () => {
    const f = createFloor(5);
    const start = f.layout.rooms[f.layout.startId];
    const cells = minimapCells(f);
    const neighbours = Object.values(start.doors).map((id) => f.layout.rooms[id!]);
    expect(cells).toHaveLength(1 + neighbours.length);
    expect(cells).toContainEqual({ gx: start.gx, gy: start.gy, kind: 'start', current: true, visited: true });
    for (const n of neighbours) {
      expect(cells).toContainEqual({ gx: n.gx, gy: n.gy, kind: n.kind, current: false, visited: false });
    }
  });
  it('follows the player and keeps visited rooms', () => {
    const f = createFloor(5);
    const start = f.layout.rooms[f.layout.startId];
    const next = f.layout.rooms[Object.values(start.doors)[0]!];
    enterRoom(f, next.id, null);
    const cells = minimapCells(f);
    expect(cells.find((c) => c.current)).toMatchObject({ gx: next.gx, gy: next.gy, visited: true });
    expect(cells.find((c) => c.gx === start.gx && c.gy === start.gy)).toMatchObject({ visited: true, current: false });
  });
});

describe('minimapAlpha', () => {
  it('fades the minimap when something stands in the room corner under it', () => {
    expect(minimapAlpha([{ x: 120, y: 72 }])).toBe(0.85);
    expect(minimapAlpha([{ x: 120, y: 72 }, { x: 200, y: 40 }])).toBe(0.25);
    expect(minimapAlpha([{ x: 200, y: 90 }])).toBe(0.85);
  });
});
