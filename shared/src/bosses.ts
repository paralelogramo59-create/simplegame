/**
 * The twelve bosses, one script each (see bossScript.ts): what they throw at the player in each of
 * their three stages, built from the shapes in patterns.ts. Every attack warns first; rings keep
 * their gaps wide enough to walk through from about 45 px away; walls always leave a hole near the
 * player; spirals turn slower than the player walks round them (fairness.test.ts checks all of it
 * with a dodging bot).
 */
import {
  BIG_ZOMBIE_MAX_TINY, DT, FIRE_DAMAGE, FIRE_RADIUS, FIRE_WARN, NECRO_CAP, NECRO_SKELETON_HP, OGRE_AIR, OGRE_AIR_LOCK, OGRE_AIR_SPEED, OGRE_DASH_SPEED,
  PUDDLE_RADIUS, PUDDLE_TTL, PUDDLE_TTL_ENRAGED, QUEEN_TINY_CAP, RAT_CAP, ROOM_H, ROOM_W, SLAM_DAMAGE, SLAM_RADIUS, SPIT_SPREAD, SPIT_WARN, TICK_RATE, TILE, TRAIL_RADIUS, TRAIL_TTL,
} from './constants';
import { aimAtPlayer, dash, randomSpot, spawnBeside } from './enemies';
import { EDGE_SPAWN, aimOf, fan, rain, ring, shot, wall, type ShotSpec, type WallDir } from './patterns';
import { rand } from './rng';
import { clamp, radiusOf } from './sim';
import type { Attack, BossScript, Ctx, Stage } from './bossScript';
import type { BulletLook, Enemy, EnemyKind, RoomState } from './types';

const by = <T>(s: Stage, a: T, b: T, c: T): T => (s === 1 ? a : s === 2 ? b : c);
const polar = (from: { x: number; y: number }, angle: number, dist: number) => ({ x: from.x + Math.cos(angle) * dist, y: from.y + Math.sin(angle) * dist });
const inRoom = (x: number, y: number, r: number) => ({ x: clamp(x, TILE + r, ROOM_W - TILE - r), y: clamp(y, TILE + r, ROOM_H - TILE - r) });
const count = (state: RoomState, kind: EnemyKind): number => state.enemies.filter((o) => o.kind === kind).length;

// ---- Things that land on the floor ----

const fire = (state: RoomState, x: number, y: number, warn = FIRE_WARN): void => {
  const at = inRoom(x, y, FIRE_RADIUS);
  state.hazards.push({ id: state.nextId++, kind: 'fire', x: at.x, y: at.y, radius: FIRE_RADIUS, warn, ttl: 1, damage: FIRE_DAMAGE });
};
const slam = (state: RoomState, e: Enemy): void => {
  state.hazards.push({ id: state.nextId++, kind: 'slam', x: e.x, y: e.y, radius: SLAM_RADIUS, warn: 0, ttl: 1, damage: SLAM_DAMAGE });
};
/** A warned puddle that burns until the room is cleared. */
const flask = (state: RoomState, x: number, y: number, radius: number, ttl: number): void => {
  const at = inRoom(x, y, radius);
  state.hazards.push({ id: state.nextId++, kind: 'flask', x: at.x, y: at.y, radius, warn: 30, ttl: 1, damage: 1, puddleTtl: ttl });
};
/** A blob that lands as a puddle. */
const spit = (state: RoomState, x: number, y: number, ttl: number): void => {
  const at = inRoom(x, y, PUDDLE_RADIUS);
  state.hazards.push({ id: state.nextId++, kind: 'spit', x: at.x, y: at.y, radius: PUDDLE_RADIUS, warn: SPIT_WARN, ttl: 1, damage: 0, puddleTtl: ttl });
};
const trail = (state: RoomState, e: Enemy): void => {
  state.hazards.push({ id: state.nextId++, kind: 'trail', x: e.x, y: e.y, radius: TRAIL_RADIUS * 1.5, warn: 0, ttl: TRAIL_TTL, damage: 1 });
};

// ---- Attack builders ----

/** Rings of `n` bullets, each one turned half a gap from the one before. */
function rings(o: { name: string; tele: number; rounds: (s: Stage) => number; every: number; n: (s: Stage) => number; speed: number; look: BulletLook }): Attack {
  return {
    name: o.name, tele: o.tele, dur: (s) => o.rounds(s) * o.every,
    run: (c) => {
      if (c.t % o.every !== 0) return;
      const n = o.n(c.stage);
      ring(c.state, c.e, n, (c.t / o.every) % 2 === 0 ? 0 : Math.PI / n, { speed: o.speed, look: o.look });
    },
  };
}

/** Streams that turn around the boss: `arms` bullets at once, a little further round each time (back the other way after `reverseAt`). */
function spiral(o: { name: string; tele: number; dur: (s: Stage) => number; arms: (s: Stage) => number; every: number; step: number; speed: number; look: BulletLook; accel?: [number, number]; reverseAt?: number }): Attack {
  return {
    name: o.name, tele: o.tele, dur: o.dur,
    run: (c) => {
      if (c.t % o.every !== 0) return;
      const bs = c.e.bs!;
      bs.a += o.step * (o.reverseAt !== undefined && c.t >= o.reverseAt ? -1 : 1);
      const n = o.arms(c.stage);
      const spec: ShotSpec = { speed: o.speed, look: o.look, ...(o.accel ? { accel: o.accel[0], vmax: o.accel[1] } : {}) };
      for (let j = 0; j < n; j++) shot(c.state, c.e, bs.a + (j * 2 * Math.PI) / n, spec);
    },
  };
}

/** Aimed fans, `every` ticks apart; with `blink` the boss first jumps to another spot (far from the player). */
function volleys(o: { name: string; tele: number; rounds: (s: Stage) => number; every: number; n: (s: Stage) => number; spread: number; speed: number; look: BulletLook; blink?: boolean }): Attack {
  const lead = o.blink ? 6 : 0;
  return {
    name: o.name, tele: o.tele, dur: (s) => lead + o.rounds(s) * o.every,
    run: (c) => {
      if (o.blink && c.t === 0) {
        const spot = randomSpot(c.state, radiusOf(c.e), 70, c.nav);
        if (spot) { c.e.x = spot.x; c.e.y = spot.y; }
      }
      const k = c.t - lead;
      if (k < 0 || k % o.every !== 0) return;
      fan(c.state, c.e, aimOf(c.e, c.p), o.n(c.stage), o.spread, { speed: o.speed, look: o.look });
    },
  };
}

/** One tick (`k` since this dash began) of a dash at where the player stood when it began: a warning, then the run. */
function dashTick(c: Ctx, k: number, windup: number, speed: number): void {
  if (k === 0) aimAtPlayer(c.state, c.e);
  if (k < windup) { c.e.tele = windup - k; return; }
  dash(c.e, speed * DT, c.nav);
}

/** Ticks a boss pants, flashing, after its last dash before the closing shot. */
const PANT = 14;

/** Dashes in a row. `during` runs every tick of a run; `after` once, after the last dash and a moment of panting. */
function dashes(o: { name: string; count: (s: Stage) => number; windup: number; ticks: number; speed: number; during?: (c: Ctx, k: number) => void; after?: (c: Ctx) => void }): Attack {
  const cycle = o.windup + o.ticks;
  const pant = o.after ? PANT : 0;
  return {
    name: o.name, tele: 0, dur: (s) => o.count(s) * cycle + pant,
    run: (c) => {
      const end = o.count(c.stage) * cycle;
      if (c.t >= end) {
        c.e.tele = end + pant - c.t;
        if (c.t === end + pant - 1) o.after?.(c);
        return;
      }
      const k = c.t % cycle;
      dashTick(c, k, o.windup, o.speed);
      if (k >= o.windup) o.during?.(c, k);
    },
  };
}

/** Leaps: untouchable in the air with a shadow that chases the player and stops a moment before the slam. `land` runs every tick after the landing (`since`: ticks since). */
const LAND_TAIL = 16;
function leaps(o: { name: string; count: (s: Stage) => number; tele: number; land: (c: Ctx, since: number) => void }): Attack {
  const cycle = OGRE_AIR + LAND_TAIL;
  return {
    name: o.name, tele: o.tele, dur: (s) => o.count(s) * cycle,
    run: (c) => {
      const k = c.t % cycle, e = c.e;
      if (k < OGRE_AIR) {
        e.air = true;
        // The screen draws the arc of the jump from the ticks left in the air.
        e.timer = OGRE_AIR - k;
        const dx = c.p.x - e.x, dy = c.p.y - e.y, d = Math.hypot(dx, dy);
        if (d > 0 && OGRE_AIR - k > OGRE_AIR_LOCK) {
          const step = Math.min(OGRE_AIR_SPEED * DT, d);
          e.x += (dx / d) * step;
          e.y += (dy / d) * step;
        }
        return;
      }
      if (k === OGRE_AIR) { e.air = false; slam(c.state, e); }
      o.land(c, k - OGRE_AIR);
    },
  };
}

/** Calls monsters (never past `cap`) between two slow rings. */
function summons(o: { name: string; tele: number; kind: EnemyKind; cap: (s: Stage) => number; per: (s: Stage) => number; n: (s: Stage) => number; look: BulletLook; hp?: number }): Attack {
  return {
    name: o.name, tele: o.tele, dur: 60,
    run: (c) => {
      const n = o.n(c.stage);
      if (c.t === 0 || c.t === 30) ring(c.state, c.e, n, c.t === 0 ? 0 : Math.PI / n, { speed: 45, look: o.look });
      if (c.t !== 10) return;
      for (let i = 0; i < o.per(c.stage) && count(c.state, o.kind) < o.cap(c.stage); i++) {
        const m = spawnBeside(c.state, c.e, o.kind);
        if (o.hp !== undefined) m.hp = o.hp;
      }
    },
  };
}

/** Walls of bullets across the room, each with a hole near the player. */
function walls(o: { name: string; tele: number; walls: (s: Stage) => number; every: number; dir: (i: number) => WallDir; speed: number; look: BulletLook }): Attack {
  return {
    name: o.name, tele: o.tele, dur: (s) => o.walls(s) * o.every,
    run: (c) => {
      if (c.t % o.every !== 0) return;
      const dir = o.dir(c.t / o.every);
      const across = dir === 'down' || dir === 'up';
      const near = across ? c.p.x : c.p.y;
      const lo = TILE + 20, hi = (across ? ROOM_W : ROOM_H) - TILE - 20;
      wall(c.state, dir, [clamp(near + (rand(c.state) - 0.5) * 48, lo, hi)], 36, 12, { speed: o.speed, look: o.look });
    },
  };
}

/** Bullets that hang in a circle round the boss, then fly at the player one after another. */
function stamps(o: { name: string; tele: number; n: (s: Stage) => number; radius: number; hold: number; speed: number; look: BulletLook }): Attack {
  return {
    name: o.name, tele: o.tele, dur: (s) => o.hold + o.n(s) * 5 + 24,
    run: (c) => {
      if (c.t !== 0) return;
      const n = o.n(c.stage);
      for (let i = 0; i < n; i++) {
        const at = polar(c.e, (i * 2 * Math.PI) / n + 0.3, o.radius);
        shot(c.state, inRoom(at.x, at.y, 5), 0, { speed: o.speed, look: o.look, r: 3.5, hold: o.hold + i * 5 });
      }
    },
  };
}

/** Bullets lobbed at where the player stands that burst there into a ring of shards. */
function lobs(o: { name: string; tele: number; dur: (s: Stage) => number; every: (s: Stage) => number; shards: (s: Stage) => number; speed: number; look: BulletLook }): Attack {
  return {
    name: o.name, tele: o.tele, dur: o.dur,
    run: (c) => {
      if (c.t % o.every(c.stage) !== 0) return;
      const dist = Math.hypot(c.p.x - c.e.x, c.p.y - c.e.y);
      const ticks = Math.max(10, Math.round((dist / o.speed) * TICK_RATE));
      shot(c.state, c.e, c.aim, { speed: o.speed, r: 4.5, look: o.look, fuse: { ticks, shards: o.shards(c.stage), speed: 50 } });
    },
  };
}

/** Fire circles that land round the player (from stage 2, one right on them). */
function fireRain(o: { name: string; tele: number; waves: (s: Stage) => number; n: (s: Stage) => number }): Attack {
  return {
    name: o.name, tele: o.tele, dur: (s) => o.waves(s) * 50,
    run: (c) => {
      if (c.t % 50 !== 0) return;
      for (let i = 0; i < o.n(c.stage); i++) {
        const onPlayer = c.stage > 1 && i === 0;
        const a = rand(c.state) * Math.PI * 2, d = FIRE_RADIUS + rand(c.state) * (SPIT_SPREAD + 10 - FIRE_RADIUS);
        fire(c.state, c.p.x + (onPlayer ? 0 : Math.cos(a) * d), c.p.y + (onPlayer ? 0 : Math.sin(a) * d));
      }
    },
  };
}

/** Fireballs that ricochet round the room. */
function bouncers(o: { name: string; tele: number; n: (s: Stage) => number; speed: number; look: BulletLook; bounces: number }): Attack {
  return {
    name: o.name, tele: o.tele, dur: 30,
    run: (c) => { if (c.t === 0) fan(c.state, c.e, c.aim, o.n(c.stage), 0.5, { speed: o.speed, r: 4, look: o.look, bounces: o.bounces, range: 330 }); },
  };
}

/** Fans whose bullets all curve, each its own way: a flower that opens as it flies. */
function blooms(o: { name: string; tele: number; dur: number; every: number; n: (s: Stage) => number; gap: number; speed: number; look: BulletLook; curve: number; flip?: number }): Attack {
  return {
    name: o.name, tele: o.tele, dur: o.dur,
    run: (c) => {
      if (c.t % o.every !== 0) return;
      const n = o.n(c.stage);
      for (let i = 0; i < n; i++) {
        const side = i - (n - 1) / 2;
        shot(c.state, c.e, c.aim + side * o.gap, { speed: o.speed, look: o.look, curve: o.flip ? (i % 2 === 0 ? o.curve : -o.curve) : side * o.curve, flip: o.flip });
      }
    },
  };
}

/** A stream swept to and fro round the direction the player was in. */
function streams(o: { name: string; tele: number; dur: number; sweep: number; speed: (c: Ctx) => number; look: BulletLook; extra?: (c: Ctx) => void }): Attack {
  return {
    name: o.name, tele: o.tele, dur: o.dur,
    run: (c) => {
      if (c.t === 0) c.e.bs!.a = c.aim;
      if (c.t % 2 === 0) shot(c.state, c.e, c.e.bs!.a + Math.sin(c.t * 0.08) * o.sweep + (rand(c.state) - 0.5) * 0.2, { speed: o.speed(c), look: o.look });
      o.extra?.(c);
    },
  };
}

const script = (look: BulletLook, speed: number, first: number, rest: [number, number, number], attacks: [Attack[], Attack[], Attack[]]): BossScript => ({
  look, speed, first,
  stages: { 1: { rest: rest[0], attacks: attacks[0] }, 2: { rest: rest[1], attacks: attacks[1] }, 3: { rest: rest[2], attacks: attacks[2] } },
});

// ---- Phase 1: Porão ----

const OGRE_RUSH = dashes({ name: 'investida', count: (s) => by(s, 2, 3, 3), windup: 22, ticks: 12, speed: OGRE_DASH_SPEED,
  after: (c) => fan(c.state, c.e, aimOf(c.e, c.p), by(c.stage, 5, 5, 7), 0.3, { speed: 70, look: 'bone' }) });
const OGRE_ROCKS = lobs({ name: 'pedrada', tele: 18, dur: (s) => by(s, 50, 70, 90), every: (s) => by(s, 16, 14, 12), shards: (s) => by(s, 6, 7, 8), speed: 75, look: 'bone' });
const OGRE_LEAP = leaps({ name: 'salto', count: (s) => by(s, 1, 2, 2), tele: 14,
  land: (c, k) => {
    const n = by(c.stage, 12, 14, 16);
    if (k === 0) ring(c.state, c.e, n, 0, { speed: 55, look: 'bone' });
    if (k === 10 && c.stage > 1) ring(c.state, c.e, n, Math.PI / n, { speed: 55, look: 'bone' });
  } });
const OGRE_RAGE: Attack = {
  name: 'estouro', tele: 16, dur: 96,
  run: (c) => {
    if (c.t % 24 !== 0) return;
    ring(c.state, c.e, 10, (c.t / 24) * 0.31, { speed: 52, look: 'bone' });
    for (let i = 0; i < 3; i++) fire(c.state, c.p.x + (rand(c.state) - 0.5) * 70, c.p.y + (rand(c.state) - 0.5) * 50);
  },
};
const OGRE = script('bone', 20, 31, [28, 22, 15], [[OGRE_RUSH, OGRE_ROCKS, OGRE_LEAP], [OGRE_RUSH, OGRE_ROCKS, OGRE_LEAP], [OGRE_RUSH, OGRE_LEAP, OGRE_RAGE]]);

const NECRO_SOULS = spiral({ name: 'almas', tele: 16, dur: (s) => by(s, 90, 100, 110), arms: (s) => by(s, 2, 3, 4), every: 5, step: 0.11, speed: 55, look: 'ice' });
const NECRO_FAN = volleys({ name: 'leque', tele: 12, rounds: (s) => by(s, 3, 3, 4), every: 18, n: (s) => by(s, 5, 5, 7), spread: 0.3, speed: 80, look: 'ice', blink: true });
const NECRO_CALL = summons({ name: 'invocacao', tele: 20, kind: 'skeleton', cap: (s) => by(s, NECRO_CAP, NECRO_CAP + 1, NECRO_CAP + 2), per: (s) => by(s, 1, 2, 2), n: (s) => by(s, 10, 12, 12), look: 'ice', hp: NECRO_SKELETON_HP });
const NECRO_STARS: Attack = {
  name: 'chuva', tele: 18, dur: 120,
  run: (c) => {
    if (c.t % 10 !== 0) return;
    for (let i = 0; i < 2; i++) {
      const x = TILE + 12 + rand(c.state) * (ROOM_W - 2 * (TILE + 12));
      shot(c.state, { x, y: EDGE_SPAWN }, Math.PI / 2, { speed: 48, r: 4, look: 'ice', fuse: { ticks: 40 + Math.floor(rand(c.state) * 26), shards: 6, speed: 52 } });
    }
  },
};
const NECRO = script('ice', 14, 28, [31, 24, 17], [[NECRO_SOULS, NECRO_FAN, NECRO_CALL], [NECRO_SOULS, NECRO_FAN, NECRO_CALL, NECRO_STARS], [NECRO_SOULS, NECRO_FAN, NECRO_STARS, NECRO_CALL]]);

const RAT_SWARM = blooms({ name: 'enxame', tele: 14, dur: 80, every: 10, n: (s) => by(s, 3, 4, 5), gap: 0.38, speed: 68, look: 'bone', curve: 1.1, flip: 16 });
const RAT_BROOD = summons({ name: 'ninhada', tele: 16, kind: 'tinyZombie', cap: (s) => by(s, RAT_CAP, RAT_CAP + 1, RAT_CAP + 2), per: (s) => by(s, 1, 2, 3), n: (s) => by(s, 8, 10, 12), look: 'bone' });
const RAT_RUSH = dashes({ name: 'arrancada', count: (s) => by(s, 2, 3, 3), windup: 18, ticks: 14, speed: 150,
  // The trail it leaves hangs where it passed, then flies at the player one by one, in the order it was laid.
  during: (c, k) => { if (k % 2 === 0) shot(c.state, c.e, 0, { speed: 65, look: 'bone', r: 3, hold: 34 + 3 * k }); } });
const RAT_SPIN = spiral({ name: 'rodopio', tele: 16, dur: () => 90, arms: () => 2, every: 5, step: 0.12, speed: 62, look: 'bone', reverseAt: 45 });
const RAT = script('bone', 24, 21, [25, 20, 14], [[RAT_SWARM, RAT_BROOD, RAT_RUSH], [RAT_SWARM, RAT_BROOD, RAT_RUSH], [RAT_SWARM, RAT_RUSH, RAT_SPIN]]);

// ---- Phase 2: Esgoto ----

const ZOMBIE_VOMIT = streams({ name: 'vomito', tele: 22, dur: 84, sweep: 0.5, speed: (c) => 45 + rand(c.state) * 40, look: 'slime' });
const ZOMBIE_GOO: Attack = {
  name: 'gosma', tele: 14, dur: 40,
  run: (c) => {
    if (c.t !== 0) return;
    for (let i = 0; i < by(c.stage, 2, 3, 4); i++) {
      const a = rand(c.state) * Math.PI * 2, d = rand(c.state) * SPIT_SPREAD;
      spit(c.state, c.p.x + Math.cos(a) * d, c.p.y + Math.sin(a) * d, c.stage === 1 ? PUDDLE_TTL : PUDDLE_TTL_ENRAGED);
    }
  },
};
const ZOMBIE_CALL = summons({ name: 'convoca', tele: 16, kind: 'tinyZombie', cap: () => BIG_ZOMBIE_MAX_TINY, per: (s) => by(s, 1, 2, 2), n: (s) => by(s, 8, 10, 12), look: 'slime' });
const ZOMBIE_BUBBLES: Attack = {
  name: 'bolhas', tele: 20, dur: 80,
  run: (c) => { if (c.t % 40 === 0) ring(c.state, c.e, 6, (c.t / 40) * 0.5, { speed: 38, r: 4.5, look: 'slime', fuse: { ticks: 42, shards: 6, speed: 50 } }); },
};
const ZOMBIE_SPLASH = blooms({ name: 'respingo', tele: 16, dur: 70, every: 14, n: (s) => by(s, 5, 8, 10), gap: 0.3, speed: 64, look: 'slime', curve: 0.4 });
const ZOMBIE_TIDE = walls({ name: 'torrente', tele: 22, walls: (s) => by(s, 1, 2, 2), every: 46, dir: (i) => (i % 2 === 0 ? 'down' : 'up'), speed: 52, look: 'slime' });
const ZOMBIE = script('slime', 14, 28, [31, 24, 17], [[ZOMBIE_VOMIT, ZOMBIE_GOO, ZOMBIE_CALL], [ZOMBIE_VOMIT, ZOMBIE_GOO, ZOMBIE_BUBBLES, ZOMBIE_CALL, ZOMBIE_SPLASH], [ZOMBIE_VOMIT, ZOMBIE_GOO, ZOMBIE_SPLASH, ZOMBIE_BUBBLES, ZOMBIE_CALL, ZOMBIE_TIDE]]);

const QUEEN_SPIT = blooms({ name: 'cuspe', tele: 16, dur: 70, every: 14, n: (s) => by(s, 5, 7, 9), gap: 0.3, speed: 62, look: 'slime', curve: 0.35 });
const QUEEN_RUSH = dashes({ name: 'investida', count: (s) => by(s, 1, 2, 2), windup: 24, ticks: 18, speed: 130, during: (c, k) => { if (k % 4 === 0) trail(c.state, c.e); } });
const QUEEN_BROOD = summons({ name: 'filhotes', tele: 16, kind: 'tinySlug', cap: (s) => by(s, QUEEN_TINY_CAP, QUEEN_TINY_CAP + 1, QUEEN_TINY_CAP + 2), per: (s) => by(s, 1, 2, 2), n: (s) => by(s, 8, 10, 12), look: 'slime' });
const QUEEN_TIDE = walls({ name: 'mare', tele: 22, walls: (s) => by(s, 1, 1, 2), every: 50, dir: (i) => (i % 2 === 0 ? 'right' : 'left'), speed: 46, look: 'slime' });
const QUEEN_FLOOD: Attack = {
  name: 'inundacao', tele: 20, dur: 50,
  run: (c) => {
    if (c.t !== 0) return;
    for (let i = 0; i < 5; i++) flask(c.state, TILE + 14 + rand(c.state) * (ROOM_W - 2 * (TILE + 14)), TILE + 14 + rand(c.state) * (ROOM_H - 2 * (TILE + 14)), 14, 240);
  },
};
const QUEEN_RINGS = rings({ name: 'aneis', tele: 14, rounds: (s) => by(s, 3, 3, 4), every: 22, n: (s) => by(s, 12, 12, 14), speed: 52, look: 'slime' });
const QUEEN = script('slime', 14, 28, [31, 24, 17], [[QUEEN_SPIT, QUEEN_RUSH, QUEEN_BROOD], [QUEEN_SPIT, QUEEN_RUSH, QUEEN_TIDE, QUEEN_FLOOD, QUEEN_RINGS, QUEEN_RINGS], [QUEEN_SPIT, QUEEN_TIDE, QUEEN_FLOOD, QUEEN_RINGS, QUEEN_SPIT]]);

const CROC_BITE = dashes({ name: 'mordida', count: (s) => by(s, 2, 3, 3), windup: 20, ticks: 12, speed: OGRE_DASH_SPEED,
  after: (c) => fan(c.state, c.e, aimOf(c.e, c.p), by(c.stage, 5, 5, 7), 0.3, { speed: 70, look: 'slime' }) });
const CROC_ROLL = spiral({ name: 'rolo', tele: 20, dur: (s) => by(s, 80, 90, 100), arms: (s) => by(s, 2, 3, 4), every: 5, step: 0.13, speed: 58, look: 'slime', reverseAt: 40 });
const CROC_LEAP = leaps({ name: 'salto', count: (s) => by(s, 1, 2, 2), tele: 14,
  land: (c, k) => {
    const n = by(c.stage, 12, 14, 16);
    if (k === 0) ring(c.state, c.e, n, 0, { speed: 55, look: 'slime' });
    if (k === 8) ring(c.state, c.e, n, 0, { speed: 85, r: 2.5, look: 'slime' });
  } });
const CROC_SPIT = volleys({ name: 'cuspe', tele: 14, rounds: (s) => by(s, 2, 3, 4), every: 16, n: (s) => by(s, 5, 5, 7), spread: 0.28, speed: 82, look: 'slime', blink: true });
const CROC = script('slime', 0, 28, [28, 21, 15], [[CROC_BITE, CROC_ROLL, CROC_LEAP], [CROC_BITE, CROC_ROLL, CROC_LEAP, CROC_SPIT], [CROC_BITE, CROC_ROLL, CROC_LEAP, CROC_SPIT]]);

// ---- Phase 3: Fornalha ----

const DEMON_RINGS = rings({ name: 'aneis', tele: 14, rounds: (s) => by(s, 3, 4, 5), every: 22, n: (s) => by(s, 12, 14, 16), speed: 55, look: 'ember' });
const DEMON_FIRE = fireRain({ name: 'chuva', tele: 10, waves: (s) => by(s, 2, 2, 3), n: (s) => by(s, 4, 6, 7) });
const DEMON_SPIRAL = spiral({ name: 'espiral', tele: 16, dur: (s) => by(s, 100, 100, 110), arms: (s) => by(s, 2, 3, 3), every: 5, step: 0.1, speed: 40, look: 'ember', accel: [55, 85] });
const DEMON_BALLS = bouncers({ name: 'bolas', tele: 18, n: (s) => by(s, 3, 4, 5), speed: 66, look: 'ember', bounces: 3 });
const DEMON = script('ember', 24, 28, [28, 21, 14], [[DEMON_RINGS, DEMON_FIRE, DEMON_SPIRAL], [DEMON_RINGS, DEMON_FIRE, DEMON_SPIRAL, DEMON_BALLS], [DEMON_RINGS, DEMON_SPIRAL, DEMON_BALLS, DEMON_RINGS]]);

const CHORT_HOP = leaps({ name: 'salto', count: (s) => by(s, 1, 1, 2), tele: 14,
  land: (c, k) => {
    if (k !== 0) return;
    const n = by(c.stage, 6, 7, 8);
    for (let i = 0; i < n; i++) {
      const at = polar(c.e, (i * 2 * Math.PI) / n, 28);
      fire(c.state, at.x, at.y);
    }
  } });
const CHORT_BREATH = streams({ name: 'sopro', tele: 24, dur: 70, sweep: 0.45, speed: () => 92, look: 'ember',
  extra: (c) => {
    if (c.t % 14 !== 0) return;
    const at = polar(c.e, c.e.bs!.a, 24 + c.t);
    fire(c.state, at.x, at.y, FIRE_WARN + 10);
  } });
const CHORT_BALLS = bouncers({ name: 'bolas', tele: 18, n: (s) => by(s, 3, 4, 5), speed: 62, look: 'ember', bounces: 3 });
const CHORT_COMETS = walls({ name: 'cometas', tele: 20, walls: (s) => by(s, 1, 1, 2), every: 48, dir: () => 'down', speed: 88, look: 'ember' });
const CHORT_BURST = volleys({ name: 'rajada', tele: 14, rounds: (s) => by(s, 2, 4, 5), every: 16, n: (s) => by(s, 5, 7, 7), spread: 0.3, speed: 84, look: 'ember', blink: true });
const CHORT = script('ember', 0, 28, [31, 24, 15], [[CHORT_HOP, CHORT_BREATH, CHORT_BALLS], [CHORT_HOP, CHORT_BREATH, CHORT_BALLS, CHORT_BURST], [CHORT_HOP, CHORT_BURST, CHORT_COMETS, CHORT_BALLS, CHORT_BURST]]);

const FORGE_SLAM = leaps({ name: 'martelada', count: (s) => by(s, 1, 2, 2), tele: 14,
  land: (c, k) => {
    if (k === 0) ring(c.state, c.e, by(c.stage, 10, 12, 14), 0, { speed: 92, r: 2.5, look: 'ember' });
    if (k === 6 && c.stage > 1) ring(c.state, c.e, 8, Math.PI / 8, { speed: 55, look: 'ember' });
  } });
const FORGE_SPARKS: Attack = {
  name: 'faiscas', tele: 16, dur: 70,
  run: (c) => { if (c.t % 14 === 0) ring(c.state, c.e, by(c.stage, 5, 5, 6), (c.t / 14) * 0.4, { speed: 75, r: 2.5, look: 'ember', bounces: 1, range: 200 }); },
};
const FORGE_ROWS: Attack = {
  name: 'fornalha', tele: 12, dur: 135,
  run: (c) => {
    if (c.t % 45 !== 0) return;
    const row = (c.t / 45) % 2 === 0;
    for (let i = 0; i < 8; i++) fire(c.state, row ? TILE + 14 + i * 26 : c.p.x, row ? c.p.y : TILE + 12 + i * 14.5, FIRE_WARN + i * 2);
  },
};
const FORGE_EMBERS = rings({ name: 'brasas', tele: 14, rounds: (s) => by(s, 3, 4, 5), every: 20, n: (s) => by(s, 10, 12, 14), speed: 60, look: 'ember' });
const FORGE = script('ember', 20, 28, [29, 22, 15], [[FORGE_SLAM, FORGE_SPARKS, FORGE_ROWS], [FORGE_SLAM, FORGE_SPARKS, FORGE_ROWS, FORGE_EMBERS], [FORGE_SLAM, FORGE_SPARKS, FORGE_ROWS, FORGE_EMBERS]]);

// ---- Phase 4: Biblioteca ----

const LIB_PAGES = blooms({ name: 'paginas', tele: 16, dur: 66, every: 22, n: (s) => by(s, 5, 7, 9), gap: 0.26, speed: 62, look: 'ink', curve: 1.3, flip: 14 });
const LIB_SHELF = walls({ name: 'estante', tele: 24, walls: (s) => by(s, 1, 1, 2), every: 52, dir: (i) => (i % 2 === 0 ? 'left' : 'right'), speed: 50, look: 'ink' });
const LIB_STAMP = stamps({ name: 'carimbo', tele: 18, n: (s) => by(s, 6, 8, 10), radius: 30, hold: 34, speed: 75, look: 'ink' });
const LIB_CALL = summons({ name: 'escribas', tele: 16, kind: 'escriba', cap: () => 2, per: () => 1, n: (s) => by(s, 8, 10, 12), look: 'ink' });
const LIB_INKFALL: Attack = {
  name: 'goteira', tele: 18, dur: 100,
  run: (c) => {
    if (c.t % 6 !== 0) return;
    const x = TILE + 10 + rand(c.state) * (ROOM_W - 2 * (TILE + 10));
    const aimed = clamp(c.p.x + (rand(c.state) - 0.5) * 40, TILE + 6, ROOM_W - TILE - 6);
    rain(c.state, c.t % 12 === 0 ? [x, aimed] : [x], { speed: 60, r: 3.5, look: 'ink' });
  },
};
const LIB = script('ink', 14, 28, [31, 24, 17], [[LIB_PAGES, LIB_SHELF, LIB_CALL], [LIB_PAGES, LIB_SHELF, LIB_STAMP, LIB_INKFALL], [LIB_PAGES, LIB_STAMP, LIB_INKFALL, LIB_PAGES]]);

const GOLEM_INK: Attack = {
  name: 'tinta', tele: 18, dur: 100,
  run: (c) => {
    if (c.t === 0) flask(c.state, c.p.x, c.p.y, 14, by(c.stage, 180, 300, 300));
    if (c.t % 6 !== 0) return;
    const x = TILE + 10 + rand(c.state) * (ROOM_W - 2 * (TILE + 10));
    const aimed = clamp(c.p.x + (rand(c.state) - 0.5) * 40, TILE + 6, ROOM_W - TILE - 6);
    rain(c.state, c.stage > 1 && c.t % 12 === 0 ? [x, aimed] : [x], { speed: 60, r: 3.5, look: 'ink' });
  },
};
const GOLEM_PILE = leaps({ name: 'pilha', count: (s) => by(s, 1, 1, 2), tele: 14,
  land: (c, k) => {
    if (k !== 0) return;
    ring(c.state, c.e, by(c.stage, 10, 12, 14), 0, { speed: 52, look: 'ink' });
    ring(c.state, c.e, 4, Math.PI / 4, { speed: 62, r: 4.5, look: 'ink', fuse: { ticks: 34, shards: 5, speed: 50 } });
  } });
const GOLEM_MOTHS = summons({ name: 'tracas', tele: 16, kind: 'traca', cap: () => 4, per: (s) => by(s, 1, 2, 2), n: (s) => by(s, 8, 10, 12), look: 'ink' });
const GOLEM_LEAVES = blooms({ name: 'folhas', tele: 16, dur: 66, every: 20, n: (s) => by(s, 4, 6, 8), gap: 0.3, speed: 60, look: 'ink', curve: 1, flip: 14 });
const GOLEM_STAMP = stamps({ name: 'carimbo', tele: 18, n: (s) => by(s, 6, 8, 10), radius: 30, hold: 34, speed: 75, look: 'ink' });
const GOLEM = script('ink', 14, 28, [31, 24, 17], [[GOLEM_INK, GOLEM_PILE, GOLEM_MOTHS], [GOLEM_INK, GOLEM_PILE, GOLEM_MOTHS, GOLEM_LEAVES], [GOLEM_INK, GOLEM_PILE, GOLEM_LEAVES, GOLEM_STAMP]]);

// ---- The last boss of a rush ----

const KING_FAN = volleys({ name: 'leque', tele: 14, rounds: (s) => by(s, 3, 3, 4), every: 18, n: (s) => by(s, 5, 7, 7), spread: 0.3, speed: 80, look: 'gold' });
const KING_RINGS = rings({ name: 'aneis', tele: 14, rounds: (s) => by(s, 3, 4, 5), every: 22, n: (s) => by(s, 12, 14, 16), speed: 58, look: 'gold' });
const KING_SPIRAL = spiral({ name: 'espiral', tele: 16, dur: () => 100, arms: (s) => by(s, 2, 3, 4), every: 5, step: 0.1, speed: 56, look: 'gold', reverseAt: 50 });
const KING_FIRE = fireRain({ name: 'chuva', tele: 10, waves: (s) => by(s, 2, 2, 3), n: (s) => by(s, 4, 6, 7) });
const KING_STAMP = stamps({ name: 'lanca', tele: 18, n: (s) => by(s, 6, 8, 10), radius: 30, hold: 34, speed: 75, look: 'gold' });
const KING_LEAP = leaps({ name: 'salto', count: (s) => by(s, 1, 1, 2), tele: 14, land: (c, k) => { if (k === 0) ring(c.state, c.e, by(c.stage, 12, 14, 16), 0, { speed: 55, look: 'gold' }); } });
const KING = script('gold', 22, 21, [25, 20, 13], [[KING_RINGS, KING_FAN, KING_FIRE], [KING_RINGS, KING_FAN, KING_SPIRAL, KING_STAMP], [KING_SPIRAL, KING_FAN, KING_STAMP, KING_LEAP, KING_FIRE]]);

export const BOSS_SCRIPTS: Partial<Record<EnemyKind, BossScript>> = {
  ogre: OGRE, necroBoss: NECRO, ratKing: RAT,
  bigZombie: ZOMBIE, queenSlug: QUEEN, crocodilo: CROC,
  demon: DEMON, chortBoss: CHORT, forjador: FORGE,
  bibliotecario: LIB, golemLivros: GOLEM,
  kingBoss: KING,
};
