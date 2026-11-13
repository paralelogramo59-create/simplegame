import { describe, it, expect } from 'vitest';
import { roomTiles } from '../src/room';

const seq = (values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe('roomTiles', () => {
  const tiles = roomTiles(15, 9, seq([0.9, 0.1, 0.5, 0.95, 0.3]));

  it('has one row per room row and one tile per column', () => {
    expect(tiles).toHaveLength(9);
    tiles.forEach((row) => expect(row).toHaveLength(15));
  });
  it('puts walls on every edge and floor everywhere else', () => {
    tiles.forEach((row, r) => row.forEach((frame, c) => {
      const edge = r === 0 || c === 0 || r === 8 || c === 14;
      expect(frame.startsWith(edge ? 'wall_' : 'floor_')).toBe(true);
    }));
  });
  it('uses the plain floor for most interior tiles', () => {
    const interior = tiles.slice(1, -1).flatMap((row) => row.slice(1, -1));
    const plain = interior.filter((f) => f === 'floor_1').length;
    expect(plain / interior.length).toBeGreaterThan(0.5);
  });
  it('opens a floor gap only at the requested doors', () => {
    const withDoors = roomTiles(15, 9, seq([0.9]), { up: true, left: true });
    expect(withDoors[0][7]).toBe('floor_1');
    expect(withDoors[4][0]).toBe('floor_1');
    expect(withDoors[8][7].startsWith('wall_')).toBe(true);
    expect(withDoors[4][14].startsWith('wall_')).toBe(true);
    expect(withDoors[0][6].startsWith('wall_')).toBe(true);
    expect(tiles[0][7].startsWith('wall_')).toBe(true);
  });
  it('is the same for the same random sequence', () => {
    expect(roomTiles(15, 9, seq([0.9, 0.1, 0.5, 0.95, 0.3]))).toEqual(tiles);
  });
});
