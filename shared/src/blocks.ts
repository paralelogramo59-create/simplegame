import { ROOM_COLS, ROOM_H, ROOM_ROWS, ROOM_W, SPIKE_PERIOD, SPIKE_UP, SPIKE_WARN, TILE, TURRET_PERIOD, TURRET_WARN } from './constants';
import type { Block, BlockKind, Obstacle } from './types';

/** Rocks, crates, pits, dart traps and chests stop anyone walking. */
export function blocksWalk(kind: BlockKind): boolean {
  return kind === 'rock' || kind === 'crate' || kind === 'crack' || kind === 'pit' || kind === 'turret' || kind === 'chest';
}

/** Rocks, crates, dart traps and chests stop shots; shots fly over pits. */
export function blocksShots(kind: BlockKind): boolean {
  return kind === 'rock' || kind === 'crate' || kind === 'crack' || kind === 'turret' || kind === 'chest';
}

/**
 * How far up a spike tile is: 0 flat, 1 and 2 rising (the warning), 3 up (it hurts).
 * Plain spikes are always up; rhythmic ones follow the beat; switched off, all lie flat.
 */
export function spikeStage(tick: number, phase: 0 | 1 | undefined, off: boolean): 0 | 1 | 2 | 3 {
  if (phase === undefined) return 3;
  if (off) return 0;
  const t = (tick + phase * SPIKE_UP) % SPIKE_PERIOD;
  if (t >= SPIKE_PERIOD - SPIKE_UP) return 3;
  if (t >= SPIKE_PERIOD - SPIKE_UP - SPIKE_WARN / 2) return 2;
  if (t >= SPIKE_PERIOD - SPIKE_UP - SPIKE_WARN) return 1;
  return 0;
}

/** Each dart trap keeps its own beat, so a row of them does not fire as one. */
const turretBeat = (b: Block, tick: number) => (tick + b.col * 11 + b.row * 7) % TURRET_PERIOD;

/** A dart trap shoots on this tick. */
export function turretFires(b: Block, tick: number): boolean {
  return turretBeat(b, tick) === 0;
}

/** One of the TURRET_WARN ticks before a dart trap shoots (it flashes). */
export function turretWarning(b: Block, tick: number): boolean {
  return turretBeat(b, tick) >= TURRET_PERIOD - TURRET_WARN;
}

/** The tile a block stands on, in world px. */
export function tileRect(b: Block): Obstacle {
  return { x: b.col * TILE, y: b.row * TILE, w: TILE, h: TILE };
}

/** Rectangles that stop walking bodies (the player and ground enemies). */
export function walkObstacles(blocks: Block[]): Obstacle[] {
  return blocks.filter((b) => blocksWalk(b.kind)).map(tileRect);
}

/** True when the point stands on a spikes tile that is up on this tick. */
export function onSpikes(blocks: Block[], x: number, y: number, tick = 0, off = false): boolean {
  const col = Math.floor(x / TILE), row = Math.floor(y / TILE);
  return blocks.some((b) => b.kind === 'spikes' && b.col === col && b.row === row && spikeStage(tick, b.phase, off) === 3);
}

/**
 * The centre of the inside tile nearest to (x, y) with no block at all (ties: lower row,
 * then lower column). Where a reward drops when the room centre is taken.
 */
export function freeSpot(blocks: Block[], x: number, y: number): { x: number; y: number } {
  let best: { x: number; y: number } | undefined;
  let bestDist = Infinity;
  for (let row = 1; row < ROOM_ROWS - 1; row++) {
    for (let col = 1; col < ROOM_COLS - 1; col++) {
      if (blocks.some((b) => b.col === col && b.row === row)) continue;
      const cx = col * TILE + TILE / 2, cy = row * TILE + TILE / 2;
      const d = Math.hypot(cx - x, cy - y);
      if (d < bestDist) {
        bestDist = d;
        best = { x: cx, y: cy };
      }
    }
  }
  return best ?? { x, y };
}

/** A blast breaks the rocks and crates whose tile it reaches into debris; nothing else breaks. */
export function blastBlocks(blocks: Block[], x: number, y: number, r: number): void {
  for (const b of blocks) {
    if (b.kind !== 'rock' && b.kind !== 'crate' && b.kind !== 'crack') continue;
    const nx = Math.max(b.col * TILE, Math.min(x, b.col * TILE + TILE));
    const ny = Math.max(b.row * TILE, Math.min(y, b.row * TILE + TILE));
    if (Math.hypot(nx - x, ny - y) > r) continue;
    b.kind = 'debris';
    delete b.hp;
  }
}

/** A shot's damage on a block: a crate loses it and breaks into debris at 0; nothing else changes. */
export function hitBlock(b: Block, damage: number): void {
  if (b.kind !== 'crate' && b.kind !== 'crack') return;
  b.hp = (b.hp ?? 0) - damage;
  if (b.hp > 0) return;
  b.kind = 'debris';
  delete b.hp;
}

/** Up, right, down, left: the fixed order every search and step choice uses. */
const NEIGHBOURS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

const overlaps = (x: number, y: number, r: number, o: Obstacle) =>
  x + r > o.x && x - r < o.x + o.w && y + r > o.y && y - r < o.y + o.h;

/**
 * Steps from the target's tile to every inside tile, walking around tiles that stop
 * walking (breadth-first, fixed neighbour order). Index `row * ROOM_COLS + col`;
 * Infinity for walls, blocked tiles and tiles that can't be reached.
 */
export function flowField(blocks: Block[], target: { x: number; y: number }): number[] {
  const field: number[] = new Array(ROOM_COLS * ROOM_ROWS).fill(Infinity);
  const blocked = new Set(blocks.filter((b) => blocksWalk(b.kind)).map((b) => b.row * ROOM_COLS + b.col));
  const col = Math.min(ROOM_COLS - 2, Math.max(1, Math.floor(target.x / TILE)));
  const row = Math.min(ROOM_ROWS - 2, Math.max(1, Math.floor(target.y / TILE)));
  const queue = [row * ROOM_COLS + col];
  field[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    const c = i % ROOM_COLS, r = Math.floor(i / ROOM_COLS);
    for (const [dc, dr] of NEIGHBOURS) {
      const nc = c + dc, nr = r + dr;
      if (nc < 1 || nr < 1 || nc > ROOM_COLS - 2 || nr > ROOM_ROWS - 2) continue;
      const n = nr * ROOM_COLS + nc;
      if (blocked.has(n) || field[n] !== Infinity) continue;
      field[n] = field[i] + 1;
      queue.push(n);
    }
  }
  return field;
}

/**
 * True when a body of `radius` (a square, like moveBody's test) can go straight from a to b
 * without overlapping any of the rectangles: the segment against each rectangle grown by
 * the radius (touching an edge is not overlapping).
 */
export function clearLine(obstacles: Obstacle[], a: { x: number; y: number }, b: { x: number; y: number }, radius: number): boolean {
  return !obstacles.some((o) => segmentCrossesBox(a, b, o.x - radius, o.y - radius, o.x + o.w + radius, o.y + o.h + radius));
}

/** Slab test: does the segment pass through the open box (x0, x1) × (y0, y1)? */
function segmentCrossesBox(a: { x: number; y: number }, b: { x: number; y: number }, x0: number, y0: number, x1: number, y1: number): boolean {
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[a.x, b.x - a.x, x0, x1], [a.y, b.y - a.y, y0, y1]]) {
    if (d === 0) {
      if (p <= lo || p >= hi) return false;
      continue;
    }
    const ta = (lo - p) / d, tb = (hi - p) / d;
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
    if (t0 >= t1) return false;
  }
  return true;
}

/**
 * Where a walker heads next: straight at `to` when nothing is in the way, else the centre
 * of the neighbouring tile that is fewest steps from the target; `to` if no tile is closer.
 */
export function waypoint(field: number[], obstacles: Obstacle[], from: { x: number; y: number }, to: { x: number; y: number }, radius: number): { x: number; y: number } {
  if (clearLine(obstacles, from, to, radius)) return to;
  const c = Math.floor(from.x / TILE), r = Math.floor(from.y / TILE);
  let best = field[r * ROOM_COLS + c] ?? Infinity;
  let next: { x: number; y: number } | undefined;
  for (const [dc, dr] of NEIGHBOURS) {
    const v = field[(r + dr) * ROOM_COLS + c + dc] ?? Infinity;
    if (v < best) {
      best = v;
      next = { x: (c + dc) * TILE + TILE / 2, y: (r + dr) * TILE + TILE / 2 };
    }
  }
  return next ?? to;
}

/**
 * Moves a body out of every rectangle it overlaps, along the shallowest way out that keeps
 * it inside the walls and clear of the other rectangles (the shallowest inside the walls
 * when none is clear).
 */
export function pushOut(body: { x: number; y: number }, radius: number, obstacles: Obstacle[]): void {
  const minX = TILE + radius, maxX = ROOM_W - TILE - radius, minY = TILE + radius, maxY = ROOM_H - TILE - radius;
  const inside = (x: number, y: number) => x >= minX && x <= maxX && y >= minY && y <= maxY;
  for (let pass = 0; pass < 3; pass++) {
    for (const o of obstacles) {
      if (!overlaps(body.x, body.y, radius, o)) continue;
      const ways = [
        { x: o.x - radius, y: body.y },
        { x: o.x + o.w + radius, y: body.y },
        { x: body.x, y: o.y - radius },
        { x: body.x, y: o.y + o.h + radius },
      ].filter((w) => inside(w.x, w.y))
        .sort((a, b) => Math.hypot(a.x - body.x, a.y - body.y) - Math.hypot(b.x - body.x, b.y - body.y));
      const clear = ways.find((w) => !obstacles.some((q) => overlaps(w.x, w.y, radius, q)));
      const way = clear ?? ways[0];
      if (way) {
        body.x = way.x;
        body.y = way.y;
      }
    }
  }
}
