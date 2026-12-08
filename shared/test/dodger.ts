/**
 * A bot that dodges perfectly well, used to check that the bosses are fair: if even this bot (which
 * sees every bullet, circle and body, knows how each bullet will fly and never hesitates) keeps being
 * hit, no human can avoid it. Each tick it looks ahead along nine moves and takes the one that stays
 * clear longest. It also sees where a flashing boss is about to dash.
 */
import { DT, PLAYER_RADIUS, ROOM_H, ROOM_W, SLAM_RADIUS, TILE, radiusOf, type Bullet, type Input, type RoomState } from '../src/index';
import { BOSS_SCRIPTS } from '../src/bosses';

/** Ticks it looks ahead. */
const AHEAD = 28;
/** Extra clearance it keeps from everything. */
const MARGIN = 1.5;
/** How fast and how long the bosses dash (the warning shows which way). */
const DASH_SPEED = 145;
const DASH_TICKS = 18;
const CANDIDATES: [number, number][] = [[0, 0], ...Array.from({ length: 8 }, (_, i): [number, number] => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)])];
const LO_X = TILE + PLAYER_RADIUS, HI_X = ROOM_W - TILE - PLAYER_RADIUS;
const LO_Y = TILE + PLAYER_RADIUS, HI_Y = ROOM_H - TILE - PLAYER_RADIUS;

/** Something that hurts: a circle (already grown by the player's) at a known place for each of the next ticks. */
interface Threat {
  r: number;
  /** First and last tick (counted from now) it hurts. */
  from: number;
  to: number;
  xs: number[];
  ys: number[];
}

const still = (x: number, y: number, r: number, from: number, to: number): Threat => ({ r, from, to, xs: Array(AHEAD + 1).fill(x), ys: Array(AHEAD + 1).fill(y) });

/** Where a monster bullet will be at each of the next ticks, flown the way the simulation flies it (and the shards it bursts into). */
function flyBullet(b: Bullet, player: { x: number; y: number }, out: Threat[]): void {
  const r = b.radius + PLAYER_RADIUS + MARGIN;
  const xs = [b.x], ys = [b.y];
  let x = b.x, y = b.y, vx = b.vx, vy = b.vy, ttl = b.ttl, age = b.age ?? 0, curve = b.curve ?? 0, bounces = b.bounces ?? 0, held = b.hold?.t ?? 0;
  let last = AHEAD;
  for (let k = 1; k <= AHEAD; k++) {
    if (held > 0 && --held === 0) {
      // It flies at wherever the player stands (as of now).
      const d = Math.hypot(player.x - x, player.y - y) || 1;
      vx = ((player.x - x) / d) * b.hold!.speed;
      vy = ((player.y - y) / d) * b.hold!.speed;
    }
    if (b.accel && b.vmax) {
      const sp = Math.hypot(vx, vy);
      if (sp > 0 && sp < b.vmax) {
        const m = Math.min(b.vmax, sp + b.accel * DT) / sp;
        vx *= m;
        vy *= m;
      }
    }
    if (curve) {
      age++;
      if (b.flip && age % b.flip === 0) curve = -curve;
      const c = Math.cos(curve * DT), s = Math.sin(curve * DT);
      const nx = vx * c - vy * s;
      vy = vx * s + vy * c;
      vx = nx;
    }
    x += vx * DT;
    y += vy * DT;
    ttl--;
    const minX = TILE + b.radius, maxX = ROOM_W - TILE - b.radius, minY = TILE + b.radius, maxY = ROOM_H - TILE - b.radius;
    const outside = x < minX || x > maxX || y < minY || y > maxY;
    if (ttl <= 0 || (outside && bounces <= 0)) {
      last = k - 1;
      // It bursts where it ends.
      if (b.fuse) {
        const heading = Math.atan2(vy, vx), f = b.fuse;
        const bx = Math.min(ROOM_W - TILE - 3, Math.max(TILE + 3, x)), by = Math.min(ROOM_H - TILE - 3, Math.max(TILE + 3, y));
        for (let i = 0; i < f.shards; i++) {
          const a = f.arc === undefined ? heading + (i * 2 * Math.PI) / f.shards : heading + (i - (f.shards - 1) / 2) * (f.arc / Math.max(1, f.shards - 1));
          const shard = still(bx, by, 2.5 + PLAYER_RADIUS + MARGIN, k, AHEAD);
          for (let j = k; j <= AHEAD; j++) {
            shard.xs[j] = bx + Math.cos(a) * f.speed * DT * (j - k);
            shard.ys[j] = by + Math.sin(a) * f.speed * DT * (j - k);
          }
          out.push(shard);
        }
      }
      break;
    }
    if (outside) {
      bounces--;
      if (x < minX || x > maxX) { vx = -vx; x = Math.min(maxX, Math.max(minX, x)); }
      if (y < minY || y > maxY) { vy = -vy; y = Math.min(maxY, Math.max(minY, y)); }
    }
    xs.push(x);
    ys.push(y);
  }
  while (xs.length <= AHEAD) { xs.push(x); ys.push(y); }
  out.push({ r, from: 0, to: last, xs, ys });
}

/** Everything that could hurt in the next ticks. */
function threats(state: RoomState): Threat[] {
  const list: Threat[] = [];
  const p = state.player;
  for (const b of state.enemyBullets) flyBullet(b, p, list);
  for (const h of state.hazards) {
    if (h.damage <= 0 && h.kind !== 'spit') continue;
    // A blob lands as a puddle that hurts for its time.
    const from = h.warn + (h.kind === 'spit' ? 1 : 0);
    const to = h.kind === 'spit' ? from + (h.puddleTtl ?? 180) : h.warn + h.ttl;
    list.push(still(h.x, h.y, h.radius + PLAYER_RADIUS + MARGIN, from, to));
  }
  for (const e of state.enemies) {
    // A boss in the air is a shadow that lands near where it is (it drifts toward the player a little first).
    if (e.air) {
      list.push(still(e.x, e.y, SLAM_RADIUS + 14 + PLAYER_RADIUS + MARGIN, 0, AHEAD));
      continue;
    }
    list.push(still(e.x, e.y, radiusOf(e) + PLAYER_RADIUS + MARGIN, 0, AHEAD));
    if ((e.tele ?? 0) <= 0) continue;
    // A boss winding up a dash goes along the line it faces when the warning ends.
    const attack = e.bs && e.bs.t >= 0 ? BOSS_SCRIPTS[e.kind]?.stages[e.bs.stage].attacks[e.bs.i].name : undefined;
    if (attack === 'investida' || attack === 'mordida' || attack === 'arrancada') {
      const dash = still(e.x, e.y, radiusOf(e) + PLAYER_RADIUS + MARGIN, e.tele!, e.tele! + DASH_TICKS);
      for (let k = e.tele!; k <= AHEAD; k++) {
        dash.xs[k] = e.x + e.vx * DASH_SPEED * DT * (k - e.tele!);
        dash.ys[k] = e.y + e.vy * DASH_SPEED * DT * (k - e.tele!);
      }
      list.push(dash);
    }
  }
  // Only what can come within reach of wherever the player might get to matters.
  const reach = AHEAD * 2.4 + MARGIN;
  return list.filter((t) => {
    for (let k = t.from; k <= Math.min(t.to, AHEAD); k++) {
      const dx = t.xs[k] - p.x, dy = t.ys[k] - p.y, far = reach + t.r;
      if (dx * dx + dy * dy < far * far) return true;
    }
    return false;
  });
}

/** Along a move: the tick it first gets hit (AHEAD + 1 when never) and how close it comes to anything (px short of touching; negative when inside). */
function along(list: Threat[], x0: number, y0: number, dx: number, dy: number, speed: number): { hitAt: number; room: number } {
  let x = x0, y = y0, hitAt = AHEAD + 1, room = Infinity;
  for (let k = 1; k <= AHEAD; k++) {
    x = Math.min(HI_X, Math.max(LO_X, x + dx * speed * DT));
    y = Math.min(HI_Y, Math.max(LO_Y, y + dy * speed * DT));
    for (const t of list) {
      if (k < t.from || k > t.to) continue;
      const dx = t.xs[k] - x, dy = t.ys[k] - y;
      // Squared first: only the ones close enough to matter pay for the root.
      if (dx * dx + dy * dy > (t.r + 14) * (t.r + 14)) continue;
      const gap = Math.sqrt(dx * dx + dy * dy) - t.r;
      if (gap < room) room = gap;
      if (gap < 0 && k < hitAt) hitAt = k;
    }
  }
  return { hitAt, room };
}

/** The move for this tick. `last` is the move it made before, kept when nothing is better (no jitter). */
export function dodge(state: RoomState, speed: number, last: number): { input: Input; pick: number } {
  const p = state.player;
  const list = threats(state);
  let best = -1, bestScore = -Infinity;
  CANDIDATES.forEach(([dx, dy], i) => {
    const { hitAt, room } = along(list, p.x, p.y, dx, dy, speed);
    // Among equally safe moves: more room, then nearer the middle of the room (never pinned in a corner).
    const nx = Math.min(HI_X, Math.max(LO_X, p.x + dx * speed * DT * 8)), ny = Math.min(HI_Y, Math.max(LO_Y, p.y + dy * speed * DT * 8));
    const centre = -Math.hypot(nx - ROOM_W / 2, ny - ROOM_H / 2) * 0.03;
    const score = hitAt * 10 + Math.max(-12, Math.min(room, 12)) * 0.4 + centre + (i === last ? 0.05 : 0);
    if (score > bestScore) { bestScore = score; best = i; }
  });
  const [mx, my] = CANDIDATES[best];
  return { input: { moveX: mx, moveY: my, aimX: 0, aimY: 0 }, pick: best };
}
