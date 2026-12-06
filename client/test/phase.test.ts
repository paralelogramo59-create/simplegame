import { describe, it, expect } from 'vitest';
import { blockFrame, blockView } from '../src/blocks';
import { themed } from '../src/phase';
import { roomTiles } from '../src/room';

describe('themed frames', () => {
  it('leaves the Porão as it is and prefixes the room tiles of the other phases', () => {
    expect(themed('floor_3', 1)).toBe('floor_3');
    expect(themed('floor_3', 2)).toBe('p2_floor_3');
    expect(themed('wall_edge_left', 3)).toBe('p3_wall_edge_left');
    expect(themed('hole', 2)).toBe('p2_hole');
  });
  it('leaves frames that have no themed version alone', () => {
    expect(themed('crate', 3)).toBe('crate');
    expect(themed('wall_banner_red', 2)).toBe('wall_banner_red');
  });
});

describe('a themed room', () => {
  it('draws every tile with the phase prefix', () => {
    const tiles = roomTiles(15, 9, () => 0.5, {}, 2);
    for (const row of tiles) for (const frame of row) expect(frame.startsWith('p2_')).toBe(true);
    expect(roomTiles(15, 9, () => 0.5, {}, 1).flat().some((f) => f.startsWith('p'))).toBe(false);
  });
  it('shows the pit as water or lava', () => {
    expect(blockView('pit', 3).frame).toBe('p3_hole');
    expect(blockView('rock', 3).frame).toBe('rock');
    expect(blockFrame({ col: 1, row: 1, kind: 'pit' }, 0, false, 2)).toBe('p2_hole');
  });
});
