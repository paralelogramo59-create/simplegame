import { describe, it, expect } from 'vitest';
import {
  CRATE_HP, DEFAULT_STATS, DOOR_FRONT, DOOR_POINT, ENTER_GRACE, ITEM_ROOM_GRID, LAYOUTS, SLOT_WEIGHT, STAT_CAPS, SWARM_OFFSETS, TILE,
  createRoom, mirrorGrid, parseGrid, step, type Dir, type Input,
} from '../src/index';

const ROWS = 7, COLS = 13;
const LEGEND = /^[.#co^wsfhz]+$/;
const MIRRORS = [[false, false], [true, false], [false, true], [true, true]] as const;
/** Every layout in all four mirrors. */
const variants = LAYOUTS.flatMap((l, i) => MIRRORS.map(([fx, fy]) => ({ i, tier: l.tier, fx, fy, grid: mirrorGrid(l.grid, fx, fy) })));
/** Layout cell of a room tile. */
const cellOf = (grid: readonly string[], col: number, row: number) => grid[row - 1][col - 1];
const solid = (ch: string) => ch === '#' || ch === 'c' || ch === 'o';

/** Room tiles (col, row) reachable from the up door's front over cells that are not solid. */
function reachable(grid: readonly string[]): Set<string> {
  const start = DOOR_FRONT.up;
  const seen = new Set([`${start.col},${start.row}`]);
  const queue = [[start.col, start.row]];
  while (queue.length) {
    const [c, r] = queue.shift()!;
    for (const [dc, dr] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nc = c + dc, nr = r + dr;
      if (nc < 1 || nr < 1 || nc > COLS || nr > ROWS || seen.has(`${nc},${nr}`)) continue;
      if (solid(cellOf(grid, nc, nr))) continue;
      seen.add(`${nc},${nr}`);
      queue.push([nc, nr]);
    }
  }
  return seen;
}

function expectConnected(grid: readonly string[], label: string) {
  const seen = reachable(grid);
  for (let r = 1; r <= ROWS; r++) {
    for (let c = 1; c <= COLS; c++) {
      if (!solid(cellOf(grid, c, r))) expect(seen.has(`${c},${r}`), `${label} cell ${c},${r}`).toBe(true);
    }
  }
}

describe('room layouts', () => {
  it('grids are 7 rows of 13 legend characters', () => {
    for (const [i, l] of LAYOUTS.entries()) {
      expect(l.grid, `layout ${i}`).toHaveLength(ROWS);
      for (const row of l.grid) {
        expect(row, `layout ${i}`).toHaveLength(COLS);
        expect(row, `layout ${i}`).toMatch(LEGEND);
      }
    }
  });

  it('has at least 8, 8 and 9 layouts of tiers 1, 2 and 3', () => {
    const count = (t: number) => LAYOUTS.filter((l) => l.tier === t).length;
    expect(count(1)).toBeGreaterThanOrEqual(8);
    expect(count(2)).toBeGreaterThanOrEqual(8);
    expect(count(3)).toBeGreaterThanOrEqual(9);
  });

  it('keeps every door front plain floor', () => {
    for (const v of variants) {
      for (const dir of Object.keys(DOOR_FRONT) as Dir[]) {
        const { col, row } = DOOR_FRONT[dir];
        expect(cellOf(v.grid, col, row), `layout ${v.i} ${v.fx}/${v.fy} ${dir}`).toBe('.');
      }
    }
  });

  it('connects every walkable cell', () => {
    for (const v of variants) expectConnected(v.grid, `layout ${v.i} ${v.fx}/${v.fy}`);
  });

  it('slot weight is tier + 2', () => {
    for (const v of variants) {
      const weight = parseGrid(v.grid).slots.reduce((n, s) => n + SLOT_WEIGHT[s.role], 0);
      expect(weight, `layout ${v.i}`).toBe(v.tier + 2);
    }
  });

  it('keeps spawns 40 px from every door point', () => {
    for (const v of variants) {
      for (const s of parseGrid(v.grid).slots) {
        const cx = s.col * TILE + TILE / 2, cy = s.row * TILE + TILE / 2;
        const spots = s.role === 'swarm' ? SWARM_OFFSETS.map(([dx, dy]) => [cx + dx, cy + dy]) : [[cx, cy]];
        for (const [x, y] of spots) {
          for (const p of Object.values(DOOR_POINT)) {
            expect(Math.hypot(x - p.x, y - p.y), `layout ${v.i} ${v.fx}/${v.fy} slot ${s.col},${s.row}`).toBeGreaterThanOrEqual(40);
          }
        }
      }
    }
  });

  it('mirrorGrid flips columns and rows, and twice is the identity', () => {
    const grid = ['#............', ...Array(5).fill('.............'), '............c'];
    expect(mirrorGrid(grid, true, false)[0]).toBe('............#');
    expect(mirrorGrid(grid, false, true)[0]).toBe('............c');
    expect(mirrorGrid(grid, false, true)[6]).toBe('#............');
    for (const l of LAYOUTS) {
      for (const [fx, fy] of MIRRORS) expect(mirrorGrid(mirrorGrid(l.grid, fx, fy), fx, fy)).toEqual([...l.grid]);
    }
  });

  it('parseGrid gives crates CRATE_HP and room tile coordinates', () => {
    const grid = ['c...........w', ...Array(5).fill('.............'), 'o...........^'];
    const { blocks, slots } = parseGrid(grid);
    expect(CRATE_HP).toBe(3);
    expect(blocks).toEqual([
      { col: 1, row: 1, kind: 'crate', hp: 3 },
      { col: 1, row: 7, kind: 'pit' },
      { col: 13, row: 7, kind: 'spikes' },
    ]);
    expect(slots).toEqual([{ role: 'walker', col: 13, row: 1 }]);
  });

  it('ITEM_ROOM_GRID keeps the door fronts, the centre and both item spots free and connected', () => {
    expect(ITEM_ROOM_GRID).toHaveLength(ROWS);
    for (const [fx, fy] of MIRRORS) {
      const grid = mirrorGrid(ITEM_ROOM_GRID, fx, fy);
      for (const { col, row } of [...Object.values(DOOR_FRONT), { col: 7, row: 4 }, { col: 5, row: 2 }, { col: 10, row: 2 }]) {
        expect(cellOf(grid, col, row)).toBe('.');
      }
      expectConnected(grid, 'item room');
      expect(parseGrid(grid).slots).toEqual([]);
    }
  });
});

describe('entering a layout room', () => {
  it('walking straight in through any door at top speed for the entry grace costs no health', () => {
    const fast = { ...DEFAULT_STATS, speed: STAT_CAPS.speed[1] };
    const inward: Record<Dir, Input> = {
      up: { moveX: 0, moveY: 1, aimX: 0, aimY: 0 }, down: { moveX: 0, moveY: -1, aimX: 0, aimY: 0 },
      left: { moveX: 1, moveY: 0, aimX: 0, aimY: 0 }, right: { moveX: -1, moveY: 0, aimX: 0, aimY: 0 },
    };
    const hurt: string[] = [];
    for (const v of variants) {
      for (const dir of Object.keys(DOOR_POINT) as Dir[]) {
        const s = createRoom(1, DEFAULT_STATS);
        s.enemies = [];
        s.blocks = parseGrid(v.grid).blocks;
        s.player.x = DOOR_POINT[dir].x;
        s.player.y = DOOR_POINT[dir].y;
        for (let t = 0; t < ENTER_GRACE; t++) step(s, inward[dir], fast);
        if (s.player.hp < DEFAULT_STATS.maxHp) hurt.push(`layout ${v.i} ${v.fx}/${v.fy} from ${dir}`);
      }
    }
    expect(hurt).toEqual([]);
  });
});
