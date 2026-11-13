/** Chance that an interior tile uses a decorated floor instead of the plain one. */
const DECOR_CHANCE = 0.15;
const DECOR = ['floor_2', 'floor_3', 'floor_4', 'floor_5', 'floor_6', 'floor_7', 'floor_8'];

/**
 * Frame names (0x72 DungeonTileset II) for a room of cols x rows tiles.
 * The outer ring is wall, the rest floor. `rand` returns floats in [0, 1).
 */
export function roomTiles(cols: number, rows: number, rand: () => number): string[][] {
  const tiles: string[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: string[] = [];
    for (let c = 0; c < cols; c++) row.push(tileAt(r, c, rows, cols, rand));
    tiles.push(row);
  }
  return tiles;
}

function tileAt(r: number, c: number, rows: number, cols: number, rand: () => number): string {
  const left = c === 0, right = c === cols - 1;
  if (r === 0 || r === rows - 1) return left ? 'wall_left' : right ? 'wall_right' : 'wall_mid';
  if (left) return 'wall_edge_left';
  if (right) return 'wall_edge_right';
  return rand() < DECOR_CHANCE ? DECOR[Math.floor(rand() * DECOR.length)] : 'floor_1';
}
