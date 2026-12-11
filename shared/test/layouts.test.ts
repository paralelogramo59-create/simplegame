import { describe, it, expect } from 'vitest';
import {
  CRATE_HP, DEFAULT_STATS, DOOR_FRONT, DOOR_POINT, ENTER_GRACE, ITEM_ROOM_GRID, LAYOUTS, SLOT_WEIGHT, STAT_CAPS, SWARM_OFFSETS, TILE,
  CHALLENGE_LAYOUTS, SPIKE_PERIOD, TURRET_PERIOD, TURRET_WARN,
  challengeGrid, createRoom, freeSpot, mirrorGrid, parseGrid, spikeStage, step, turretFires, turretWarning, type Dir, type Input,
} from '../src/index';

const ROWS = 7, COLS = 13;
const LEGEND = /^[.#co^xybUDLRB~OWvVPTwsfhz]+$/;
const MIRRORS = [[false, false], [true, false], [false, true], [true, true]] as const;
/** Every layout in all four mirrors. */
const variants = LAYOUTS.flatMap((l, i) => MIRRORS.map(([fx, fy]) => ({ i, tier: l.tier, phase: l.phase, fx, fy, grid: mirrorGrid(l.grid, fx, fy) })));
/** Layout cell of a room tile. */
const cellOf = (grid: readonly string[], col: number, row: number) => grid[row - 1][col - 1];
const solid = (ch: string) => '#coUDLRBT'.includes(ch);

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

const FAMILY = { down: ['down', 'up'], left: ['left', 'right'] } as const;
/** Every challenge layout, turned to each door it fits, in both flips. */
const challengeVariants = CHALLENGE_LAYOUTS.flatMap((l, i) => FAMILY[l.door].flatMap((door) =>
  [false, true].map((flip) => ({ i, door: door as Dir, flip, grid: challengeGrid(i, door, flip) }))));
const walkBlocked = (ch: string) => '#coUDLRk'.includes(ch);

describe('challenge layouts', () => {
  it('challenge grids are 7 rows of 13 legend characters, one button, one chest, no enemy slots', () => {
    expect(CHALLENGE_LAYOUTS.filter((l) => l.door === 'down').length).toBeGreaterThanOrEqual(2);
    expect(CHALLENGE_LAYOUTS.filter((l) => l.door === 'left').length).toBeGreaterThanOrEqual(2);
    for (const [i, l] of CHALLENGE_LAYOUTS.entries()) {
      expect(l.grid, `challenge ${i}`).toHaveLength(ROWS);
      for (const row of l.grid) expect(row, `challenge ${i}`).toMatch(/^[.#co^xybkUDLR]{13}$/);
      const all = l.grid.join('');
      expect(all.split('b').length - 1, `challenge ${i}`).toBe(1);
      expect(all.split('k').length - 1, `challenge ${i}`).toBe(1);
      expect(parseGrid(l.grid).slots).toEqual([]);
    }
  });

  it('keep the door front plain floor and the button and the reward spot reachable', () => {
    for (const v of challengeVariants) {
      const label = `challenge ${v.i} ${v.door} ${v.flip}`;
      const front = DOOR_FRONT[v.door];
      expect(cellOf(v.grid, front.col, front.row), label).toBe('.');
      const { blocks } = parseGrid(v.grid);
      const seen = new Set([`${front.col},${front.row}`]);
      const queue = [[front.col, front.row]];
      while (queue.length) {
        const [c, r] = queue.shift()!;
        for (const [dc, dr] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
          const nc = c + dc, nr = r + dr;
          if (nc < 1 || nr < 1 || nc > COLS || nr > ROWS || seen.has(`${nc},${nr}`) || walkBlocked(cellOf(v.grid, nc, nr))) continue;
          seen.add(`${nc},${nr}`);
          queue.push([nc, nr]);
        }
      }
      const button = blocks.find((b) => b.kind === 'button')!;
      const chest = blocks.find((b) => b.kind === 'chest')!;
      const spot = freeSpot(blocks, chest.col * TILE + 8, chest.row * TILE + 8);
      expect(seen.has(`${button.col},${button.row}`), `${label} button`).toBe(true);
      expect(seen.has(`${Math.floor(spot.x / TILE)},${Math.floor(spot.y / TILE)}`), `${label} reward`).toBe(true);
    }
  });

  it('mirrorGrid turns dart traps with the flip', () => {
    const grid = ['R...........U', ...Array(5).fill('.............'), 'L...........D'];
    expect(mirrorGrid(grid, true, false)[0]).toBe('U...........L');
    expect(mirrorGrid(grid, false, true)[0]).toBe('L...........U');
    expect(mirrorGrid(grid, false, true)[6]).toBe('R...........D');
    expect(parseGrid(grid).blocks.filter((b) => b.kind === 'turret').map((b) => b.dir)).toEqual(['right', 'up', 'left', 'down']);
  });

  it('spikeStage follows the 60-tick rhythm with a warning, and phases alternate', () => {
    const stages = Array.from({ length: 60 }, (_, t) => spikeStage(t, 0, false));
    expect(stages.slice(0, 20).every((s) => s === 0)).toBe(true);
    expect(stages.slice(20, 25).every((s) => s === 1)).toBe(true);
    expect(stages.slice(25, 30).every((s) => s === 2)).toBe(true);
    expect(stages.slice(30, 60).every((s) => s === 3)).toBe(true);
    for (let t = 0; t < 120; t++) expect(spikeStage(t, 1, false)).toBe(spikeStage(t + 30, 0, false));
    expect(spikeStage(45, 0, true)).toBe(0);
    expect(spikeStage(5, undefined, false)).toBe(3);
    expect(SPIKE_PERIOD).toBe(60);
  });

  it('turretFires once every TURRET_PERIOD ticks and warns TURRET_WARN ticks before', () => {
    const b = { col: 3, row: 2, kind: 'turret' as const, dir: 'right' as const };
    const fires = Array.from({ length: TURRET_PERIOD * 3 }, (_, t) => t).filter((t) => turretFires(b, t));
    expect(fires).toHaveLength(3);
    expect(fires[1] - fires[0]).toBe(TURRET_PERIOD);
    const warn = Array.from({ length: TURRET_PERIOD }, (_, i) => fires[1] - TURRET_PERIOD + i).filter((t) => turretWarning(b, t));
    expect(warn).toEqual(Array.from({ length: TURRET_WARN }, (_, i) => fires[1] - TURRET_WARN + i));
  });
});
