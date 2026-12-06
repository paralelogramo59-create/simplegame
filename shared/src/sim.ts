import {
  BAT_TURN_TICKS,
  BIG_ZOMBIE_FIRE,
  BIG_ZOMBIE_GOO,
  BIG_ZOMBIE_MAX_TINY,
  BIG_ZOMBIE_SUMMON,
  BIG_ZOMBIE_SUMMON_ENRAGED,
  BOSS_BURST,
  BRUTE_SHIELD,
  BRUTE_TURN,
  BOSS_SHOTS,
  BOSS_SHOT_SPEED,
  CHARGER_DASH,
  CHARGER_REST,
  CHARGER_WINDUP,
  CONTACT_DAMAGE,
  DART_RANGE,
  DART_SPEED,
  DEMON_RAIN_EVERY,
  DROWNED_LUNGE_SPEED,
  DROWNED_LUNGE_TICKS,
  DROWNED_NEAR,
  DROWNED_REST,
  DROWNED_WINDUP,
  DOC_THROW,
  CHORT_HOP,
  CHORTB_REST,
  CHORTB_RING,
  CHORTB_WINDUP,
  NECRO_CAP,
  NECRO_CAP_ENRAGED,
  NECRO_RING_ENRAGED,
  NECRO_RING_EVERY,
  NECRO_SUMMON,
  NECRO_SUMMON_ENRAGED,
  NECRO_TELE_DAMAGE,
  NECRO_TELE_ENRAGED,
  NECRO_WARN,
  QUEEN_CHARGE,
  QUEEN_DASH,
  QUEEN_DASH_SPEED,
  QUEEN_FLOOD,
  QUEEN_SPIT,
  QUEEN_SPIT_ENRAGED,
  QUEEN_TINY_CAP,
  QUEEN_TINY_CAP_ENRAGED,
  QUEEN_TRAIL,
  QUEEN_WINDUP,
  CHORT_LAND,
  CHORT_REST,
  CHORT_SHOT_GAP,
  FLASK_RADIUS,
  FLASK_WARN,
  MUD_KEEP,
  MUD_SHOTS,
  MUD_SUBMERGED,
  MUD_UP,
  SHAMAN_EVERY,
  SHAMAN_FAR,
  SHAMAN_HOMING,
  SHAMAN_SHOT_SPEED,
  SHAMAN_WARN,
  WOGOL_LANE,
  WOGOL_REST,
  WOGOL_RUSH,
  WOGOL_SPEED,
  WOGOL_WINDUP,
  DEMON_RING_EVERY,
  DT,
  ENEMY,
  ENEMY_COUNT,
  ENEMY_SHOT_RADIUS,
  ENEMY_SHOT_RANGE,
  ENEMY_SHOT_SPEED,
  FIRE_COUNT,
  FIRE_COUNT_ENRAGED,
  FIRE_DAMAGE,
  FIRE_RADIUS,
  FIRE_SPREAD,
  FIRE_WARN,
  HOMING_RANGE,
  HOMING_TURN,
  INVULN_TICKS,
  OGRE_AIR,
  OGRE_AIR_LOCK,
  OGRE_AIR_SPEED,
  OGRE_DASHES,
  OGRE_DASH_SPEED,
  OGRE_DASH_TICKS,
  OGRE_FAN,
  OGRE_FAN_ENRAGED,
  OGRE_FAN_SPREAD,
  OGRE_LEAP_EVERY,
  OGRE_REST,
  PLAYER_RADIUS,
  PUDDLE_RADIUS,
  PUDDLE_TTL,
  PUDDLE_TTL_ENRAGED,
  PUMPKIN_SHOTS,
  ROOM_COLS,
  ROOM_H,
  ROOM_W,
  SHIELD_RECHARGE,
  SHOOTER_DELAY,
  SKELETON_FIRE,
  SKELETON_TURN,
  SLAM_DAMAGE,
  SLAM_RADIUS,
  SLAM_SHOTS,
  SLUG_TRAIL_EVERY,
  SPAWN_MIN_DISTANCE,
  SPIKE_DAMAGE,
  SPIT_SPREAD,
  SPIT_WARN,
  SPREAD,
  SPREAD_WIDE,
  TICK_RATE,
  TILE,
  TRAIL_RADIUS,
  TRAIL_TTL,
  VAMPIRE_COOLDOWN,
  VAMPIRE_HITS,
  isBoss,
} from './constants';
import { blastBlocks, blocksShots, clearLine, flowField, hitBlock, onSpikes, pushOut, tileRect, turretFires, walkObstacles, waypoint } from './blocks';
import { BOOMERANG_RETURN, CHARGE_TICKS, explode, fireBeam, steerBoomerangs, stepBeams, type Beam, type ShotWorld } from './shots';
import { createRng, rand } from './rng';
import type { Bullet, Dir, Enemy, EnemyKind, Hazard, Input, Obstacle, Player, RoomState, Stats } from './types';

/** Non-finite components become 0; vectors longer than 1 are scaled to length 1. */
function sanitise(x: number, y: number): { x: number; y: number } {
  const sx = Number.isFinite(x) ? x : 0;
  const sy = Number.isFinite(y) ? y : 0;
  const len = Math.hypot(sx, sy);
  return len > 1 ? { x: sx / len, y: sy / len } : { x: sx, y: sy };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function createRoom(seed: number, stats: Stats): RoomState {
  const rng = createRng(seed);
  const state: RoomState = {
    tick: 0,
    player: { x: ROOM_W / 2, y: ROOM_H / 2, hp: stats.maxHp, fireCooldown: 0, invuln: 0 },
    enemies: [],
    bullets: [],
    enemyBullets: [],
    hazards: [],
    pickups: [],
    beams: [],
    blocks: [],
    nextId: 1,
    cleared: false,
    grace: 0,
    rng: seed >>> 0,
  };
  const r = ENEMY.chaser.radius;
  const minX = TILE + r, spanX = ROOM_W - 2 * minX;
  const minY = TILE + r, spanY = ROOM_H - 2 * minY;
  while (state.enemies.length < ENEMY_COUNT) {
    const x = minX + rng() * spanX;
    const y = minY + rng() * spanY;
    if (Math.hypot(x - state.player.x, y - state.player.y) < SPAWN_MIN_DISTANCE) continue;
    spawnEnemy(state, 'chaser', x, y);
  }
  return state;
}

/** Adds an enemy of the given kind with its starting behaviour state. */
export function spawnEnemy(state: RoomState, kind: EnemyKind, x: number, y: number): Enemy {
  const e: Enemy = { id: state.nextId++, kind, x, y, hp: ENEMY[kind].hp, vx: 0, vy: 0, timer: 0, phase: 0 };
  if (kind === 'bat') {
    turn(state, e);
    e.timer = BAT_TURN_TICKS;
  }
  if (kind === 'shooter') e.timer = SHOOTER_DELAY / 2;
  if (kind === 'charger') e.timer = CHARGER_REST;
  if (isBoss(kind)) e.timer = BOSS_BURST;
  if (kind === 'demon') {
    e.timer = DEMON_RING_EVERY;
    e.timer2 = DEMON_RAIN_EVERY;
  }
  if (kind === 'ogre') {
    e.timer = OGRE_REST;
    e.timer2 = OGRE_LEAP_EVERY;
    e.count = 0;
  }
  if (kind === 'slug') e.timer = SLUG_TRAIL_EVERY;
  if (kind === 'mud') {
    e.air = true;
    e.timer = MUD_SUBMERGED;
  }
  if (kind === 'shaman') e.timer = SHAMAN_EVERY;
  if (kind === 'chort') e.timer = CHORT_REST;
  if (kind === 'doc') e.timer = DOC_THROW / 2;
  if (kind === 'necroBoss') {
    e.timer = NECRO_RING_EVERY;
    e.timer2 = NECRO_SUMMON;
    e.count = ENEMY.necroBoss.hp;
  }
  if (kind === 'queenSlug') {
    e.timer = QUEEN_SPIT;
    e.timer2 = QUEEN_CHARGE;
    e.timer3 = QUEEN_TRAIL;
    e.count = 0;
  }
  if (kind === 'chortBoss') {
    e.timer = CHORTB_REST;
    e.count = 0;
  }
  if (kind === 'skeleton') {
    e.timer = SKELETON_FIRE;
    e.timer2 = SKELETON_TURN;
  }
  if (kind === 'bigZombie') {
    e.timer = BIG_ZOMBIE_FIRE;
    e.timer2 = BIG_ZOMBIE_SUMMON;
    e.timer3 = BIG_ZOMBIE_GOO;
  }
  state.enemies.push(e);
  return e;
}

export function step(state: RoomState, input: Input, stats: Stats): void {
  state.tick++;
  const p = state.player;
  if (p.hp <= 0) return;
  tickShield(p, stats);
  tickVampire(p);

  applyMove(p, input, stats.speed, walkObstacles(state.blocks));

  // Rocks and crates stop shots; the player's shots wear crates down.
  const solid = state.blocks.filter((b) => blocksShots(b.kind));
  const shotRects = solid.map(tileRect);
  const world = floorWorld(state, stats, shotRects);
  const nextId = () => state.nextId++;
  fireShots(state, p, input, stats, state.bullets, state.beams, world);
  // A pierced enemy is no longer a target: the shot goes on to the next one.
  steerBullets(state.bullets, (b) => state.enemies.filter((e) => !e.air && !b.hits.includes(e.id)));
  state.bullets = steerBoomerangs(state.bullets, () => p);
  state.bullets = moveBullets(state.bullets, shotRects, (i, b) => { if (b.kind !== 'bomba') hitBlock(solid[i], b.damage); },
    (b) => { if (b.kind === 'bomba') explode(b, world, state.beams, nextId); });
  hitEnemies(state, stats, world);
  state.beams = stepBeams(state.beams, world);
  enrage(state);
  // Bosses' fire, blobs and puddles go with the boss; slug trails and thrown flasks stay until the room is cleared.
  if (state.hazards.length > 0 && !state.enemies.some((e) => isBoss(e.kind))) {
    state.hazards = state.hazards.filter((h) => h.kind === 'trail' || h.kind === 'flask');
  }
  const frozen = state.grace > 0;
  if (!frozen) {
    const nav = navFor(state);
    actEnemies(state, nav);
    separate(state, nav);
  }
  if (!state.trapsOff) fireDarts(state);
  // Enemy shots that home (the shaman's) turn toward the player.
  steerBullets(state.enemyBullets, () => [state.player]);
  state.enemyBullets = moveBullets(state.enemyBullets, shotRects);
  if (p.invuln > 0) p.invuln--;
  // Telegraphed area hits resolve first: they are the big ones the player was warned about.
  stepHazards(state, stats);
  touchPlayer(state, frozen, stats);
  if (onSpikes(state.blocks, p.x, p.y, state.tick, state.trapsOff === true)) hurt(p, SPIKE_DAMAGE, stats);
  hitPlayer(state, stats);
  if (state.grace > 0) state.grace--;
  state.cleared = state.enemies.length === 0;
  // A cleared room can no longer hurt: pending area attacks go with its last enemy.
  if (state.cleared) state.hazards = [];
}

/**
 * Moves a body by one tick of input at `speed` px/s and keeps it inside the walls and out
 * of any obstacle. Each axis moves and is pushed back on its own, so a body slides along a
 * pillar instead of sticking to it. Shared with prediction.
 */
export function applyMove(p: { x: number; y: number }, input: Input, speed: number, obstacles: Obstacle[] = []): void {
  const move = sanitise(input.moveX, input.moveY);
  moveBody(p, move.x * speed * DT, move.y * speed * DT, PLAYER_RADIUS, obstacles);
}

/**
 * Moves a body of radius `r` by (dx, dy) px, keeping it inside the walls and out of the
 * obstacles: each axis moves and is pushed back on its own, so it slides along them.
 */
export function moveBody(p: { x: number; y: number }, dx: number, dy: number, r: number, obstacles: Obstacle[] = []): void {
  p.x = clamp(p.x + dx, TILE + r, ROOM_W - TILE - r);
  for (const o of obstacles) {
    if (p.x + r > o.x && p.x - r < o.x + o.w && p.y + r > o.y && p.y - r < o.y + o.h) {
      p.x = dx > 0 ? o.x - r : dx < 0 ? o.x + o.w + r : p.x;
    }
  }
  p.y = clamp(p.y + dy, TILE + r, ROOM_H - TILE - r);
  for (const o of obstacles) {
    if (p.x + r > o.x && p.x - r < o.x + o.w && p.y + r > o.y && p.y - r < o.y + o.h) {
      p.y = dy > 0 ? o.y - r : dy < 0 ? o.y + o.h + r : p.y;
    }
  }
}

/** What the player's shots meet on a floor: the room's blockers and its enemies on the ground. */
function floorWorld(state: RoomState, stats: Stats, blockers: Obstacle[]): ShotWorld {
  return {
    blockers,
    targets: state.enemies.filter((e) => !e.air).map((e) => ({ key: e.id, x: e.x, y: e.y, r: radiusOf(e) })),
    hit: (key, damage) => {
      const e = state.enemies.find((x) => x.id === key);
      if (!e) return;
      e.hp -= damage;
      landedHit(state.player, stats);
    },
    blast: (x, y, r) => blastBlocks(state.blocks, x, y, r),
    home: state.player,
  };
}

/**
 * Counts the fire cooldown down and, when aiming and ready, shoots: bullets go to `out`;
 * lasers and bolts strike at once through `world` and show in `beams`. The gas beam charges
 * while the aim is held and fires, on a full charge, when it is let go. `shotCount` fans
 * every kind.
 */
export function fireShots(
  state: { nextId: number },
  p: Player,
  input: Input,
  stats: Stats,
  out: Bullet[],
  beams?: Beam[],
  world?: ShotWorld,
  owner?: string,
): void {
  if (p.fireCooldown > 0) p.fireCooldown--;
  const aim = sanitise(input.aimX, input.aimY);
  const len = Math.hypot(aim.x, aim.y);
  const nextId = () => state.nextId++;
  const fan = (base: number, fire: (angle: number) => void) => {
    for (let i = 0; i < stats.shotCount; i++) fire(base + (i - (stats.shotCount - 1) / 2) * SPREAD);
  };
  if (stats.shot === 'botijao' && beams && world) {
    if (len > 0) {
      p.charge = Math.min(CHARGE_TICKS, (p.charge ?? 0) + 1);
      p.chargeX = aim.x;
      p.chargeY = aim.y;
      return;
    }
    const full = (p.charge ?? 0) >= CHARGE_TICKS;
    p.charge = 0;
    if (!full || p.fireCooldown > 0) return;
    fan(Math.atan2(p.chargeY ?? 0, p.chargeX ?? 1), (angle) => fireBeam('botijao', p, angle, stats, world, beams, nextId, owner));
    p.fireCooldown = stats.fireDelay;
    return;
  }
  // A charge left from another shot item (swapped while holding the aim) is dropped.
  if (p.charge) p.charge = 0;
  if (len === 0 || p.fireCooldown > 0) return;
  const base = Math.atan2(aim.y, aim.x);
  if ((stats.shot === 'laser' || stats.shot === 'raio') && beams && world) {
    const kind = stats.shot;
    fan(base, (angle) => fireBeam(kind, p, angle, stats, world, beams, nextId, owner));
    p.fireCooldown = stats.fireDelay;
    return;
  }
  const ttl = Math.round((stats.range / stats.shotSpeed) * TICK_RATE);
  const kind = stats.shot === 'bomba' || stats.shot === 'bumerangue' || stats.shot === 'lencol' ? stats.shot : undefined;
  // A slipper comes back on its own: no bounce, no homing; it goes through what it hits.
  const slipper = kind === 'bumerangue';
  for (let i = 0; i < stats.shotCount; i++) {
    const angle = base + (i - (stats.shotCount - 1) / 2) * SPREAD;
    out.push({
      id: state.nextId++,
      x: p.x,
      y: p.y,
      vx: Math.cos(angle) * stats.shotSpeed,
      vy: Math.sin(angle) * stats.shotSpeed,
      ttl,
      radius: stats.shotSize,
      damage: stats.damage,
      pierce: slipper ? 1 : stats.pierce,
      hits: [],
      ...(kind ? { kind } : {}),
      ...(stats.bounce > 0 && !slipper ? { bounces: stats.bounce } : {}),
      ...(stats.homing > 0 && !slipper ? { homing: HOMING_TURN } : {}),
    });
  }
  p.fireCooldown = stats.fireDelay;
}

/**
 * Moves bullets; removes those out of range or touching a wall or an obstacle, unless they
 * still have a bounce (then they reflect on the side they hit). `onBlock` hears every
 * touch of an obstacle, by its index (a crate takes the shot's damage).
 */
export function moveBullets(
  bullets: Bullet[],
  obstacles: Obstacle[] = [],
  onBlock?: (index: number, b: Bullet) => void,
  onEnd?: (b: Bullet) => void,
): Bullet[] {
  /** A slipper on its way out turns back instead of ending; anything else ends. */
  const stop = (b: Bullet, px: number, py: number): boolean => {
    if (b.kind === 'bumerangue' && !b.back) {
      b.back = true;
      b.hits = [];
      b.ttl = BOOMERANG_RETURN;
      b.x = px;
      b.y = py;
      return true;
    }
    onEnd?.(b);
    return false;
  };
  return bullets.filter((b) => {
    const px = b.x, py = b.y;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.ttl--;
    if (b.ttl <= 0) return stop(b, b.x, b.y);
    // Ghost shots and slippers coming home pass through obstacles (not walls).
    const solid = b.kind !== 'lencol' && !b.back ? obstacles : [];
    for (let i = 0; i < solid.length; i++) {
      const o = obstacles[i];
      const inX = b.x > o.x - b.radius && b.x < o.x + o.w + b.radius;
      const inY = b.y > o.y - b.radius && b.y < o.y + o.h + b.radius;
      if (!inX || !inY) continue;
      onBlock?.(i, b);
      if ((b.bounces ?? 0) <= 0) return stop(b, px, py);
      b.bounces = (b.bounces ?? 0) - 1;
      const wasInX = px > o.x - b.radius && px < o.x + o.w + b.radius;
      if (!wasInX) {
        b.vx = -b.vx;
        b.x = px;
      } else {
        b.vy = -b.vy;
        b.y = py;
      }
      return true;
    }
    const minX = TILE + b.radius, maxX = ROOM_W - TILE - b.radius;
    const minY = TILE + b.radius, maxY = ROOM_H - TILE - b.radius;
    const outX = b.x < minX || b.x > maxX, outY = b.y < minY || b.y > maxY;
    if (!outX && !outY) return true;
    if ((b.bounces ?? 0) <= 0) return stop(b, clamp(b.x, minX, maxX), clamp(b.y, minY, maxY));
    b.bounces = (b.bounces ?? 0) - 1;
    if (outX) {
      b.vx = -b.vx;
      b.x = clamp(b.x, minX, maxX);
    }
    if (outY) {
      b.vy = -b.vy;
      b.y = clamp(b.y, minY, maxY);
    }
    return true;
  });
}

/**
 * Teleguiado: each homing bullet turns toward its nearest target within HOMING_RANGE, by at
 * most its turn rate per second, keeping its speed.
 */
export function steerBullets(bullets: Bullet[], targetsFor: (b: Bullet) => { x: number; y: number }[]): void {
  for (const b of bullets) {
    if (!b.homing) continue;
    let best: { x: number; y: number } | undefined;
    let bestDist = HOMING_RANGE;
    for (const t of targetsFor(b)) {
      const d = Math.hypot(t.x - b.x, t.y - b.y);
      if (d <= bestDist) {
        best = t;
        bestDist = d;
      }
    }
    if (!best) continue;
    const speed = Math.hypot(b.vx, b.vy);
    const current = Math.atan2(b.vy, b.vx);
    let diff = Math.atan2(best.y - b.y, best.x - b.x) - current;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const maxTurn = b.homing * DT;
    const turned = current + clamp(diff, -maxTurn, maxTurn);
    b.vx = Math.cos(turned) * speed;
    b.vy = Math.sin(turned) * speed;
  }
}

/**
 * A bullet hits the first enemy it overlaps. Without pierce it is consumed;
 * with pierce it keeps flying and never hits the same enemy twice.
 */
function hitEnemies(state: RoomState, stats: Stats, world: ShotWorld): void {
  state.bullets = state.bullets.filter((b) => {
    const target = state.enemies.find((e) =>
      !e.air && !b.hits.includes(e.id) && Math.hypot(e.x - b.x, e.y - b.y) < b.radius + radiusOf(e));
    if (!target) return true;
    // A firecracker goes off on the first enemy it touches; its blast does the damage.
    if (b.kind === 'bomba') {
      explode(b, world, state.beams, () => state.nextId++);
      return false;
    }
    // A brute's shield eats the bullet (lasers, bolts and blasts are not stopped by it).
    if (target.kind === 'brute' && shielded(target, b)) {
      target.blockedAt = state.tick;
      return false;
    }
    target.hp -= b.damage;
    landedHit(state.player, stats);
    if (b.pierce <= 0) return false;
    b.hits.push(target.id);
    return true;
  });
  // A pumpkin bursts into a ring of shots as it dies.
  for (const e of state.enemies) {
    if (e.hp <= 0 && e.kind === 'pumpkin') {
      for (let i = 0; i < PUMPKIN_SHOTS; i++) enemyShot(state, e, (i * 2 * Math.PI) / PUMPKIN_SHOTS, ENEMY_SHOT_SPEED);
    }
  }
  state.enemies = state.enemies.filter((e) => e.hp > 0);
}

const radiusOf = (e: Enemy) => ENEMY[e.kind].radius;

/** Bosses enter their second phase once, the tick their health first drops to half. */
function enrage(state: RoomState): void {
  for (const e of state.enemies) {
    if (!e.enraged && (isBoss(e.kind) || e.kind === 'orc') && e.hp <= ENEMY[e.kind].hp / 2) e.enraged = true;
  }
}

/**
 * The one way a player loses health: nothing while invulnerable, otherwise the damage
 * and a fresh invulnerability window. Returns whether health went down.
 */
export function hurt(p: Player, damage: number, stats: Stats): boolean {
  if (p.invuln > 0) return false;
  p.invuln = INVULN_TICKS;
  // Any hit, blocked or not, restarts the shield's recharge.
  if (stats.shield > 0) p.shieldTimer = SHIELD_RECHARGE;
  if (stats.shield > 0 && p.shield === 1) {
    p.shield = 0;
    return false;
  }
  p.hp = Math.max(0, p.hp - damage);
  return true;
}

/** Escudo: raises the shield as soon as the item is in the build, and again after a quiet spell. */
export function tickShield(p: Player, stats: Stats): void {
  if (stats.shield <= 0 || p.shield === 1) return;
  if (p.shield === undefined) {
    p.shield = 1;
    return;
  }
  p.shieldTimer = Math.max(0, (p.shieldTimer ?? 0) - 1);
  if (p.shieldTimer === 0) p.shield = 1;
}

/**
 * Vampiro: VAMPIRE_HITS landed hits heal half a heart, up to max health, at most once every
 * VAMPIRE_COOLDOWN ticks (so it never out-heals a boss fight).
 */
export function landedHit(p: Player, stats: Stats): void {
  if (stats.vampire <= 0) return;
  p.hits = (p.hits ?? 0) + 1;
  if (p.hits < VAMPIRE_HITS || (p.healCooldown ?? 0) > 0) return;
  p.hp = Math.min(stats.maxHp, p.hp + 1);
  p.hits = 0;
  p.healCooldown = VAMPIRE_COOLDOWN;
}

export function tickVampire(p: Player): void {
  if ((p.healCooldown ?? 0) > 0) p.healCooldown = (p.healCooldown ?? 0) - 1;
}

/** Warnings count down; active hazards hurt a player inside them; spent ones are removed. */
export function stepHazards(state: RoomState, stats: Stats): void {
  const p = state.player;
  const landed: Hazard[] = [];
  state.hazards = state.hazards.filter((h) => {
    if (h.warn > 0) {
      h.warn--;
      return true;
    }
    if (h.damage > 0 && Math.hypot(h.x - p.x, h.y - p.y) < h.radius + PLAYER_RADIUS) hurt(p, h.damage, stats);
    if (--h.ttl > 0) return true;
    // A spit blob leaves a puddle where it lands; a flask, a burning one that lasts until the room is cleared.
    if (h.kind === 'spit' || h.kind === 'flask') {
      landed.push({ id: state.nextId++, kind: h.kind === 'spit' ? 'puddle' : 'trail', x: h.x, y: h.y, radius: h.radius, warn: 0, ttl: h.puddleTtl ?? PUDDLE_TTL, damage: 1 });
    }
    return false;
  });
  state.hazards.push(...landed);
}

function touching(e: Enemy, state: RoomState): boolean {
  return Math.hypot(e.x - state.player.x, e.y - state.player.y) < radiusOf(e) + PLAYER_RADIUS;
}

/** How ground enemies get around a room's blocks this tick: null when nothing stops walking. */
interface Nav {
  /** Steps from the player's tile (see flowField). */
  field: number[];
  obstacles: Obstacle[];
}

function navFor(state: RoomState): Nav | null {
  const obstacles = walkObstacles(state.blocks);
  return obstacles.length > 0 ? { field: flowField(state.blocks, state.player), obstacles } : null;
}

function actEnemies(state: RoomState, nav: Nav | null): void {
  for (const e of state.enemies) {
    if (e.kind === 'chaser') chase(state, e, ENEMY.chaser.speed, nav);
    else if (e.kind === 'bat') flutter(state, e);
    else if (e.kind === 'shooter') shoot(state, e);
    else if (e.kind === 'charger') charge(state, e, nav);
    else if (e.kind === 'demon') demon(state, e);
    else if (e.kind === 'ogre') ogre(state, e, nav);
    else if (e.kind === 'bigZombie') bigZombie(state, e);
    else if (e.kind === 'skeleton') skeleton(state, e, nav);
    else if (e.kind === 'tinyZombie' || e.kind === 'pumpkin' || e.kind === 'tinySlug') chase(state, e, ENEMY[e.kind].speed, nav);
    else if (e.kind === 'slug') slug(state, e, nav);
    else if (e.kind === 'drowned') drowned(state, e, nav);
    else if (e.kind === 'brute') brute(state, e, nav);
    else if (e.kind === 'mud') mud(state, e, nav);
    else if (e.kind === 'shaman') shaman(state, e, nav);
    else if (e.kind === 'chort') chort(state, e, nav);
    else if (e.kind === 'wogol') wogol(state, e, nav);
    else if (e.kind === 'doc') doc(state, e);
    else if (e.kind === 'necroBoss') necroBoss(state, e, nav);
    else if (e.kind === 'queenSlug') queenSlug(state, e, nav);
    else if (e.kind === 'chortBoss') chortBoss(state, e);
    else if (e.kind === 'orc') chase(state, e, e.enraged ? ENEMY.orc.speed * 2 : ENEMY.orc.speed, nav);
    else if (isBoss(e.kind)) boss(state, e);
  }
}

/** Ground enemies that get pushed apart. Shooters stand their ground; bats fly over everything. */
const PUSHABLE: ReadonlySet<EnemyKind> = new Set<EnemyKind>([
  'chaser', 'charger', 'skeleton', 'tinyZombie', 'orc', 'pumpkin', 'demon', 'ogre', 'bigZombie',
  'slug', 'tinySlug', 'drowned', 'brute', 'mud', 'shaman', 'chort', 'wogol', 'necroBoss', 'queenSlug', 'chortBoss',
]);
/** How far a pushed enemy may sink into the player: enough to touch (and hurt), never enough to cover them. */
const CONTACT_DEPTH = 1;

/**
 * Pushes overlapping ground enemies apart so a group never merges into one sprite.
 * When one of the two is a shooter, the other takes the whole push.
 */
function separate(state: RoomState, nav: Nav | null): void {
  const ground = state.enemies.filter((e) => e.kind !== 'bat' && !e.air);
  for (let i = 0; i < ground.length; i++) {
    for (let j = i + 1; j < ground.length; j++) {
      const a = ground[i], b = ground[j];
      const moveA = PUSHABLE.has(a.kind), moveB = PUSHABLE.has(b.kind);
      if (!moveA && !moveB) continue;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const overlap = radiusOf(a) + radiusOf(b) - dist;
      if (overlap <= 0) continue;
      // On the very same spot there is no line between them: split them sideways.
      const nx = dist > 0 ? (b.x - a.x) / dist : 1;
      const ny = dist > 0 ? (b.y - a.y) / dist : 0;
      const shareA = moveA && moveB ? (nav ? farther(nav, a, b) : 0.5) : moveA ? 1 : 0;
      a.x -= nx * overlap * shareA;
      a.y -= ny * overlap * shareA;
      b.x += nx * overlap * (1 - shareA);
      b.y += ny * overlap * (1 - shareA);
    }
  }
  // For the enemies that walk at the player, the player is a fixed body too, or a crowd
  // squeezes one of them onto the player. (A charger's dash goes through the player.)
  const p = state.player;
  for (const e of ground) {
    if (!PUSHABLE.has(e.kind)) continue;
    const r = radiusOf(e);
    const min = r + PLAYER_RADIUS - CONTACT_DEPTH;
    const dist = Math.hypot(e.x - p.x, e.y - p.y);
    if (dist < min && e.kind !== 'charger') {
      e.x = p.x + (dist > 0 ? (e.x - p.x) / dist : 1) * min;
      e.y = p.y + (dist > 0 ? (e.y - p.y) / dist : 0) * min;
    }
    e.x = clamp(e.x, TILE + r, ROOM_W - TILE - r);
    e.y = clamp(e.y, TILE + r, ROOM_H - TILE - r);
  }
  // Last: nobody ends the tick inside a rock, crate or pit.
  if (nav) for (const e of ground) pushOut(e, radiusOf(e), nav.obstacles);
}

/**
 * Around blocks, two walkers pushing each other equally can wedge side by side in a
 * one-tile gap for good. Instead the one farther from the player (more flow-field steps;
 * on a tie, the higher id) gives way completely. Returns a's share of the push.
 */
function farther(nav: Nav, a: Enemy, b: Enemy): number {
  const steps = (e: Enemy) => nav.field[Math.floor(e.y / TILE) * ROOM_COLS + Math.floor(e.x / TILE)] ?? Infinity;
  const sa = steps(a), sb = steps(b);
  if (sa !== sb) return sa > sb ? 1 : 0;
  return a.id > b.id ? 1 : 0;
}

/**
 * Phase 0 rests; phase 1 winds up, aimed at where the player was when it began;
 * phase 2 dashes along that line until the dash ends or it hits a wall.
 */
function charge(state: RoomState, e: Enemy, nav: Nav | null): void {
  if (e.phase === 0) {
    if (--e.timer > 0) return;
    const p = state.player;
    const dx = p.x - e.x, dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.vx = dx / dist;
    e.vy = dy / dist;
    e.phase = 1;
    e.timer = CHARGER_WINDUP;
    return;
  }
  if (e.phase === 1) {
    if (--e.timer > 0) return;
    e.phase = 2;
    e.timer = CHARGER_DASH;
    return;
  }
  const hitWall = dash(e, ENEMY.charger.speed * DT, nav);
  if (--e.timer <= 0 || hitWall) {
    e.phase = 0;
    e.timer = CHARGER_REST;
  }
}

/** Walks at the player; every BOSS_BURST ticks fires a ring of bullets, rotated half a gap every other time. */
function boss(state: RoomState, e: Enemy): void {
  chase(state, e);
  if (--e.timer > 0) return;
  const offset = e.phase * (Math.PI / BOSS_SHOTS);
  for (let i = 0; i < BOSS_SHOTS; i++) {
    enemyShot(state, e, offset + (i * 2 * Math.PI) / BOSS_SHOTS, BOSS_SHOT_SPEED);
  }
  e.phase = 1 - e.phase;
  e.timer = BOSS_BURST;
}

/**
 * Demônio: walks at the player and fires a ring every DEMON_RING_EVERY ticks (rotated half
 * a gap every other time); Chuva de Fogo every DEMON_RAIN_EVERY ticks. Enraged: more fire,
 * one circle right on the player, and an aimed volley halfway between rings.
 */
function demon(state: RoomState, e: Enemy): void {
  chase(state, e);
  const p = state.player;
  if (--e.timer <= 0) {
    const offset = e.phase * (Math.PI / BOSS_SHOTS);
    for (let i = 0; i < BOSS_SHOTS; i++) enemyShot(state, e, offset + (i * 2 * Math.PI) / BOSS_SHOTS, BOSS_SHOT_SPEED);
    e.phase = 1 - e.phase;
    e.timer = DEMON_RING_EVERY;
  } else if (e.enraged && e.timer === DEMON_RING_EVERY / 2) {
    const aim = Math.atan2(p.y - e.y, p.x - e.x);
    for (let i = -1; i <= 1; i++) enemyShot(state, e, aim + i * SPREAD, ENEMY_SHOT_SPEED);
  }
  e.timer2 = (e.timer2 ?? DEMON_RAIN_EVERY) - 1;
  if (e.timer2 > 0) return;
  e.timer2 = DEMON_RAIN_EVERY;
  const count = e.enraged ? FIRE_COUNT_ENRAGED : FIRE_COUNT;
  for (let i = 0; i < count; i++) {
    // Enraged, the first circle lands right where the player stands.
    const onPlayer = e.enraged && i === 0;
    const angle = rand(state) * Math.PI * 2;
    const dist = onPlayer ? 0 : FIRE_RADIUS + rand(state) * (FIRE_SPREAD - FIRE_RADIUS);
    const x = clamp(p.x + Math.cos(angle) * dist, TILE + FIRE_RADIUS, ROOM_W - TILE - FIRE_RADIUS);
    const y = clamp(p.y + Math.sin(angle) * dist, TILE + FIRE_RADIUS, ROOM_H - TILE - FIRE_RADIUS);
    state.hazards.push({ id: state.nextId++, kind: 'fire', x: onPlayer ? p.x : x, y: onPlayer ? p.y : y, radius: FIRE_RADIUS, warn: FIRE_WARN, ttl: 1, damage: FIRE_DAMAGE });
  }
}

/** Points the enemy's unit direction (vx, vy) at the player. */
function aimAtPlayer(state: RoomState, e: Enemy): void {
  const p = state.player;
  const dx = p.x - e.x, dy = p.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  e.vx = dx / dist;
  e.vy = dy / dist;
}

function startLeap(e: Enemy): void {
  e.phase = 3;
  e.air = true;
  e.timer = OGRE_AIR - 1;
}

/**
 * Ogro. Phase 0 rests; 1 winds up a dash aimed at the player; 2 dashes; after OGRE_DASHES
 * dashes it fires a fan. Phase 3 is Salto Esmagador: in the air (untouchable) its shadow
 * chases the player, then it lands with a slam and a ring of shots. Enraged: a wider fan
 * and two leaps in a row.
 */
function ogre(state: RoomState, e: Enemy, nav: Nav | null): void {
  const p = state.player;
  if (e.phase === 3) {
    const dx = p.x - e.x, dy = p.y - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0 && e.timer > OGRE_AIR_LOCK) {
      const travel = Math.min(OGRE_AIR_SPEED * DT, dist);
      e.x += (dx / dist) * travel;
      e.y += (dy / dist) * travel;
    }
    if (--e.timer > 0) return;
    e.air = false;
    state.hazards.push({ id: state.nextId++, kind: 'slam', x: e.x, y: e.y, radius: SLAM_RADIUS, warn: 0, ttl: 1, damage: SLAM_DAMAGE });
    for (let i = 0; i < SLAM_SHOTS; i++) enemyShot(state, e, (i * 2 * Math.PI) / SLAM_SHOTS, BOSS_SHOT_SPEED);
    e.count = (e.count ?? 1) - 1;
    if (e.count > 0) return startLeap(e);
    e.phase = 0;
    e.timer = OGRE_REST;
    return;
  }
  e.timer2 = (e.timer2 ?? OGRE_LEAP_EVERY) - 1;
  if (e.timer2 <= 0 && e.phase === 0) {
    e.timer2 = OGRE_LEAP_EVERY;
    e.count = e.enraged ? 2 : 1;
    return startLeap(e);
  }
  if (e.phase === 0) {
    if (--e.timer > 0) return;
    e.count = OGRE_DASHES;
    e.phase = 1;
    e.timer = CHARGER_WINDUP;
    aimAtPlayer(state, e);
    return;
  }
  if (e.phase === 1) {
    if (--e.timer > 0) return;
    e.phase = 2;
    e.timer = OGRE_DASH_TICKS;
    return;
  }
  const hitWall = dash(e, OGRE_DASH_SPEED * DT, nav);
  if (--e.timer > 0 && !hitWall) return;
  e.count = (e.count ?? 1) - 1;
  if (e.count > 0) {
    e.phase = 1;
    e.timer = CHARGER_WINDUP;
    aimAtPlayer(state, e);
    return;
  }
  const aim = Math.atan2(p.y - e.y, p.x - e.x);
  const n = e.enraged ? OGRE_FAN_ENRAGED : OGRE_FAN;
  for (let i = 0; i < n; i++) enemyShot(state, e, aim + (i - (n - 1) / 2) * OGRE_FAN_SPREAD, ENEMY_SHOT_SPEED);
  e.phase = 0;
  e.timer = OGRE_REST;
}

/** Lesma Gosmenta: crawls at the player leaving a hurting trail puddle behind it. */
function slug(state: RoomState, e: Enemy, nav: Nav | null): void {
  chase(state, e, ENEMY.slug.speed, nav);
  if (--e.timer > 0) return;
  e.timer = SLUG_TRAIL_EVERY;
  state.hazards.push({ id: state.nextId++, kind: 'trail', x: e.x, y: e.y, radius: TRAIL_RADIUS, warn: 0, ttl: TRAIL_TTL, damage: 1 });
}

/**
 * Zumbi Afogado. Phase 0 walks; closer than DROWNED_NEAR it stops and winds up (phase 1,
 * aimed at the player), lunges a short way (phase 2) and rests (phase 3).
 */
function drowned(state: RoomState, e: Enemy, nav: Nav | null): void {
  const p = state.player;
  if (e.phase === 0) {
    if (Math.hypot(p.x - e.x, p.y - e.y) < DROWNED_NEAR) {
      aimAtPlayer(state, e);
      e.phase = 1;
      e.timer = DROWNED_WINDUP;
      return;
    }
    return chase(state, e, ENEMY.drowned.speed, nav);
  }
  if (e.phase === 1) {
    if (--e.timer > 0) return;
    e.phase = 2;
    e.timer = DROWNED_LUNGE_TICKS;
    return;
  }
  if (e.phase === 2) {
    const blocked = dash(e, DROWNED_LUNGE_SPEED * DT, nav);
    if (--e.timer <= 0 || blocked) {
      e.phase = 3;
      e.timer = DROWNED_REST;
    }
    return;
  }
  if (--e.timer <= 0) e.phase = 0;
}

/**
 * Orc Brutamontes: walks at the player but turns toward it slowly (its facing is (vx, vy)),
 * so circling around gets behind its shield (see shielded).
 */
function brute(state: RoomState, e: Enemy, nav: Nav | null): void {
  const p = state.player;
  const toward = Math.atan2(p.y - e.y, p.x - e.x);
  if (e.vx === 0 && e.vy === 0) {
    e.vx = Math.cos(toward);
    e.vy = Math.sin(toward);
  }
  const now = Math.atan2(e.vy, e.vx);
  let diff = toward - now;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const turned = now + clamp(diff, -BRUTE_TURN * DT, BRUTE_TURN * DT);
  e.vx = Math.cos(turned);
  e.vy = Math.sin(turned);
  chase(state, e, ENEMY.brute.speed, nav);
}

/**
 * Monte de Lama: under the floor (air: untouchable and harmless) it creeps at the player
 * like a walker for MUD_SUBMERGED ticks, then pops up for MUD_UP ticks firing a ring of
 * MUD_SHOTS, and sinks again.
 */
function mud(state: RoomState, e: Enemy, nav: Nav | null): void {
  if (e.phase === 0) {
    // Under the floor it creeps toward the player but stops short, so it never surfaces in contact.
    if (Math.hypot(state.player.x - e.x, state.player.y - e.y) > MUD_KEEP) chase(state, e, ENEMY.mud.speed, nav);
    if (--e.timer > 0) return;
    e.phase = 1;
    e.air = false;
    e.timer = MUD_UP;
    if (nav) pushOut(e, radiusOf(e), nav.obstacles);
    // The ring is turned a corner away from the player, so standing still is safe.
    const base = Math.atan2(state.player.y - e.y, state.player.x - e.x) + Math.PI / MUD_SHOTS;
    for (let i = 0; i < MUD_SHOTS; i++) enemyShot(state, e, base + (i * 2 * Math.PI) / MUD_SHOTS, ENEMY_SHOT_SPEED);
    return;
  }
  if (--e.timer > 0) return;
  e.phase = 0;
  e.air = true;
  e.timer = MUD_SUBMERGED;
}

/** True when a body of `r` at (x, y) overlaps none of the obstacles. */
function freeAt(x: number, y: number, r: number, obstacles: Obstacle[]): boolean {
  return !obstacles.some((o) => x + r > o.x && x - r < o.x + o.w && y + r > o.y && y - r < o.y + o.h);
}

/**
 * Xamã Orc. Phase 0 keeps its distance from the player; every SHAMAN_EVERY ticks it blinks
 * (phase 1, SHAMAN_WARN ticks), teleports to a free spot at least SHAMAN_FAR px from the
 * player and fires a slow shot that homes.
 */
function shaman(state: RoomState, e: Enemy, nav: Nav | null): void {
  const p = state.player;
  const r = radiusOf(e);
  if (e.phase === 0) {
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    const step = ENEMY.shaman.speed * DT;
    if (d < 70) moveBody(e, (-dx / d) * step, (-dy / d) * step, r, nav?.obstacles);
    else if (d > 110) chase(state, e, ENEMY.shaman.speed, nav);
    if (--e.timer > 0) return;
    e.phase = 1;
    e.timer = SHAMAN_WARN;
    return;
  }
  if (--e.timer > 0) return;
  for (let tries = 0; tries < 12; tries++) {
    const x = TILE + r + rand(state) * (ROOM_W - 2 * (TILE + r));
    const y = TILE + r + rand(state) * (ROOM_H - 2 * (TILE + r));
    if (Math.hypot(x - p.x, y - p.y) < SHAMAN_FAR || !freeAt(x, y, r, nav?.obstacles ?? [])) continue;
    e.x = x;
    e.y = y;
    break;
  }
  enemyShot(state, e, Math.atan2(p.y - e.y, p.x - e.x), SHAMAN_SHOT_SPEED).homing = SHAMAN_HOMING;
  e.phase = 0;
  e.timer = SHAMAN_EVERY;
}

/**
 * Capetinha. Phase 0 rests; phase 1 hops (airborne: untouchable and harmless) to a spot
 * CHORT_LAND px from the player and fires a shot as it lands; phase 2 fires the second
 * shot CHORT_SHOT_GAP ticks later.
 */
function chort(state: RoomState, e: Enemy, nav: Nav | null): void {
  const p = state.player;
  const r = radiusOf(e);
  if (e.phase === 0) {
    if (--e.timer > 0) return;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
    // The landing spot (kept in vx, vy): on the line from the player to the chort.
    e.vx = clamp(p.x + (dx / d) * CHORT_LAND, TILE + r, ROOM_W - TILE - r);
    e.vy = clamp(p.y + (dy / d) * CHORT_LAND, TILE + r, ROOM_H - TILE - r);
    e.phase = 1;
    e.air = true;
    e.timer = CHORT_HOP;
    return;
  }
  if (e.phase === 1) {
    const left = Math.max(1, e.timer);
    e.x += (e.vx - e.x) / left;
    e.y += (e.vy - e.y) / left;
    if (--e.timer > 0) return;
    e.air = false;
    if (nav) pushOut(e, r, nav.obstacles);
    enemyShot(state, e, Math.atan2(p.y - e.y, p.x - e.x), ENEMY_SHOT_SPEED);
    e.phase = 2;
    e.timer = CHORT_SHOT_GAP;
    return;
  }
  if (--e.timer > 0) return;
  enemyShot(state, e, Math.atan2(p.y - e.y, p.x - e.x), ENEMY_SHOT_SPEED);
  e.phase = 0;
  e.timer = CHORT_REST;
}

/**
 * Bicho-Papão. Phase 0 waits until the player shares its row or column with nothing in
 * between; phase 1 winds up (aimed along that axis); phase 2 rushes until it hits something
 * or WOGOL_RUSH ticks pass; phase 3 rests.
 */
function wogol(state: RoomState, e: Enemy, nav: Nav | null): void {
  const p = state.player;
  if (e.phase === 0) {
    const sameRow = Math.abs(p.y - e.y) < WOGOL_LANE, sameCol = Math.abs(p.x - e.x) < WOGOL_LANE;
    if (!sameRow && !sameCol) return;
    if (nav && !clearLine(nav.obstacles, e, p, radiusOf(e))) return;
    e.vx = sameRow ? Math.sign(p.x - e.x) : 0;
    e.vy = sameRow ? 0 : Math.sign(p.y - e.y);
    e.phase = 1;
    e.timer = WOGOL_WINDUP;
    return;
  }
  if (e.phase === 1) {
    if (--e.timer > 0) return;
    e.phase = 2;
    e.timer = WOGOL_RUSH;
    return;
  }
  if (e.phase === 2) {
    const blocked = dash(e, WOGOL_SPEED * DT, nav);
    if (--e.timer <= 0 || blocked) {
      e.phase = 3;
      e.timer = WOGOL_REST;
    }
    return;
  }
  if (--e.timer <= 0) e.phase = 0;
}

/** Doutor da Peste: stands still and throws a flask at the player every DOC_THROW ticks (a warned circle, then a burning puddle). */
function doc(state: RoomState, e: Enemy): void {
  if (--e.timer > 0) return;
  e.timer = DOC_THROW;
  const p = state.player;
  state.hazards.push({
    id: state.nextId++, kind: 'flask', x: p.x, y: p.y, radius: FLASK_RADIUS, warn: FLASK_WARN, ttl: 1, damage: 1, puddleTtl: TRAIL_TTL,
  });
}

/** A random free spot at least `far` px from the player, or null after a few tries. */
function randomSpot(state: RoomState, r: number, far: number, nav: Nav | null): { x: number; y: number } | null {
  const p = state.player;
  for (let tries = 0; tries < 12; tries++) {
    const x = TILE + r + rand(state) * (ROOM_W - 2 * (TILE + r));
    const y = TILE + r + rand(state) * (ROOM_H - 2 * (TILE + r));
    if (Math.hypot(x - p.x, y - p.y) >= far && freeAt(x, y, r, nav?.obstacles ?? [])) return { x, y };
  }
  return null;
}

/** Puts one of `kind` next to the boss (on the side of a coin flip), inside the walls. */
function spawnBeside(state: RoomState, boss: Enemy, kind: EnemyKind): void {
  const r = ENEMY[kind].radius;
  const side = rand(state) < 0.5 ? -1 : 1;
  spawnEnemy(state, kind, clamp(boss.x + side * (radiusOf(boss) + r + 2), TILE + r, ROOM_W - TILE - r), clamp(boss.y, TILE + r, ROOM_H - TILE - r));
}

/**
 * Necromante Supremo. Phase 0 walks slowly, fires rings of 8 (rotated half a gap every other
 * time) and raises skeletons; phase 1 is the blink before it teleports away from the player,
 * after losing enough health since its last teleport (`count` keeps that health).
 */
function necroBoss(state: RoomState, e: Enemy, nav: Nav | null): void {
  const enraged = e.enraged === true;
  if (e.phase === 1) {
    if (--e.timer > 0) return;
    const spot = randomSpot(state, radiusOf(e), 70, nav);
    if (spot) {
      e.x = spot.x;
      e.y = spot.y;
    }
    e.count = e.hp;
    e.phase = 0;
    return;
  }
  chase(state, e, ENEMY.necroBoss.speed, nav);
  if (e.hp <= (e.count ?? e.hp) - (enraged ? NECRO_TELE_ENRAGED : NECRO_TELE_DAMAGE)) {
    e.phase = 1;
    e.timer = NECRO_WARN;
    return;
  }
  if (--e.timer <= 0) {
    const flip = e.timer3 ?? 0;
    for (let i = 0; i < BOSS_SHOTS; i++) enemyShot(state, e, flip * (Math.PI / BOSS_SHOTS) + (i * 2 * Math.PI) / BOSS_SHOTS, BOSS_SHOT_SPEED);
    e.timer3 = 1 - flip;
    e.timer = enraged ? NECRO_RING_ENRAGED : NECRO_RING_EVERY;
  }
  e.timer2 = (e.timer2 ?? NECRO_SUMMON) - 1;
  if (e.timer2 > 0) return;
  e.timer2 = enraged ? NECRO_SUMMON_ENRAGED : NECRO_SUMMON;
  if (state.enemies.filter((o) => o.kind === 'skeleton').length < (enraged ? NECRO_CAP_ENRAGED : NECRO_CAP)) spawnBeside(state, e, 'skeleton');
}

/**
 * Rainha Lesma. Phase 0 crawls at the player dripping trail puddles, spits tiny slugs and,
 * every QUEEN_CHARGE ticks, winds up (phase 1) and charges (phase 2), dripping trails along
 * the way. Once, at half health, she floods the room with warned flasks (`vx` marks it).
 * `count` counts the phase ticks of the windup and the charge.
 */
function queenSlug(state: RoomState, e: Enemy, nav: Nav | null): void {
  const enraged = e.enraged === true;
  if (enraged && !e.flooded) {
    e.flooded = true;
    for (let i = 0; i < QUEEN_FLOOD; i++) {
      const x = TILE + 14 + rand(state) * (ROOM_W - 2 * (TILE + 14));
      const y = TILE + 14 + rand(state) * (ROOM_H - 2 * (TILE + 14));
      state.hazards.push({ id: state.nextId++, kind: 'flask', x, y, radius: 14, warn: 30, ttl: 1, damage: 1, puddleTtl: 240 });
    }
  }
  const drip = () => state.hazards.push({ id: state.nextId++, kind: 'trail', x: e.x, y: e.y, radius: TRAIL_RADIUS * 1.5, warn: 0, ttl: TRAIL_TTL, damage: 1 });
  if (e.phase === 1) {
    if (--e.count! > 0) return;
    e.phase = 2;
    e.count = QUEEN_DASH;
    e.timer3 = 1;
    return;
  }
  if (e.phase === 2) {
    const blocked = dash(e, QUEEN_DASH_SPEED * DT, nav);
    if (--e.timer3! <= 0) {
      drip();
      e.timer3 = 4;
    }
    if (--e.count! <= 0 || blocked) {
      e.phase = 0;
      e.timer3 = QUEEN_TRAIL;
      e.timer2 = QUEEN_CHARGE;
    }
    return;
  }
  chase(state, e, ENEMY.queenSlug.speed, nav);
  if (--e.timer3! <= 0) {
    drip();
    e.timer3 = QUEEN_TRAIL;
  }
  if (--e.timer <= 0) {
    e.timer = enraged ? QUEEN_SPIT_ENRAGED : QUEEN_SPIT;
    if (state.enemies.filter((o) => o.kind === 'tinySlug').length < (enraged ? QUEEN_TINY_CAP_ENRAGED : QUEEN_TINY_CAP)) spawnBeside(state, e, 'tinySlug');
  }
  if (--e.timer2! <= 0) {
    aimAtPlayer(state, e);
    e.phase = 1;
    e.count = QUEEN_WINDUP;
  }
}

/**
 * Capetão. Phase 0 rests; then a huge hop (phase 1: in the air, its shadow chases the
 * player, then it lands with a slam and a telegraphed ring of fire) or, every third attack, a
 * fire breath (phase 4: a windup aimed at the player, then a sweep of warned fire circles).
 * `count` counts the attacks.
 */
function chortBoss(state: RoomState, e: Enemy): void {
  const p = state.player;
  const enraged = e.enraged === true;
  if (e.phase === 1) {
    const dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy);
    if (dist > 0 && e.timer > OGRE_AIR_LOCK) {
      const travel = Math.min(OGRE_AIR_SPEED * DT, dist);
      e.x += (dx / dist) * travel;
      e.y += (dy / dist) * travel;
    }
    if (--e.timer > 0) return;
    e.air = false;
    state.hazards.push({ id: state.nextId++, kind: 'slam', x: e.x, y: e.y, radius: SLAM_RADIUS, warn: 0, ttl: 1, damage: SLAM_DAMAGE });
    const n = enraged ? 8 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n;
      state.hazards.push({
        id: state.nextId++, kind: 'fire',
        x: clamp(e.x + Math.cos(a) * CHORTB_RING, TILE + FIRE_RADIUS, ROOM_W - TILE - FIRE_RADIUS),
        y: clamp(e.y + Math.sin(a) * CHORTB_RING, TILE + FIRE_RADIUS, ROOM_H - TILE - FIRE_RADIUS),
        radius: FIRE_RADIUS, warn: FIRE_WARN, ttl: 1, damage: FIRE_DAMAGE,
      });
    }
    e.phase = 0;
    e.timer = CHORTB_REST;
    e.count = (e.count ?? 0) + 1;
    return;
  }
  if (e.phase === 4) {
    if (--e.timer > 0) return;
    const n = enraged ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const dist = 20 + i * 16;
      state.hazards.push({
        id: state.nextId++, kind: 'fire',
        x: clamp(e.x + e.vx * dist, TILE + FIRE_RADIUS, ROOM_W - TILE - FIRE_RADIUS),
        y: clamp(e.y + e.vy * dist, TILE + FIRE_RADIUS, ROOM_H - TILE - FIRE_RADIUS),
        radius: FIRE_RADIUS, warn: FIRE_WARN + i * 4, ttl: 1, damage: FIRE_DAMAGE,
      });
    }
    e.phase = 0;
    e.timer = CHORTB_REST;
    e.count = (e.count ?? 0) + 1;
    return;
  }
  if (--e.timer > 0) return;
  if ((e.count ?? 0) % 3 === 2) {
    aimAtPlayer(state, e);
    e.phase = 4;
    e.timer = CHORTB_WINDUP;
    return;
  }
  startHop(e);
}

function startHop(e: Enemy): void {
  e.phase = 1;
  e.air = true;
  e.timer = OGRE_AIR - 1;
}

/** A bullet coming from within the brute's shield cone is stopped. */
function shielded(e: Enemy, b: Bullet): boolean {
  const speed = Math.hypot(b.vx, b.vy);
  if (speed === 0) return false;
  return (-b.vx / speed) * e.vx + (-b.vy / speed) * e.vy > BRUTE_SHIELD;
}

/** One tick of a dash along (vx, vy); true when a wall or a block cut it short. */
function dash(e: Enemy, travel: number, nav: Nav | null): boolean {
  const tx = e.x + e.vx * travel, ty = e.y + e.vy * travel;
  moveBody(e, e.vx * travel, e.vy * travel, radiusOf(e), nav?.obstacles);
  return e.x !== tx || e.y !== ty;
}

/** Esqueleto: keeps its distance by moving sideways to the player, fires a 3-shot spread. */
function skeleton(state: RoomState, e: Enemy, nav: Nav | null): void {
  const p = state.player;
  e.timer2 = (e.timer2 ?? SKELETON_TURN) - 1;
  if (e.timer2 <= 0) {
    e.phase = rand(state) < 0.5 ? 0 : 1;
    e.timer2 = SKELETON_TURN;
  }
  const dx = p.x - e.x, dy = p.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const side = e.phase === 0 ? 1 : -1;
  const travel = ENEMY.skeleton.speed * DT;
  moveBody(e, (-dy / dist) * side * travel, (dx / dist) * side * travel, radiusOf(e), nav?.obstacles);
  if (--e.timer > 0) return;
  const aim = Math.atan2(dy, dx);
  for (let i = -1; i <= 1; i++) enemyShot(state, e, aim + i * SPREAD_WIDE, ENEMY_SHOT_SPEED);
  e.timer = SKELETON_FIRE;
}

/**
 * Zumbi Gigante: walks slowly at the player, fires aimed shots, summons tiny zombies (never
 * more than BIG_ZOMBIE_MAX_TINY alive) and spits Gosma Toxica: warned blobs that land as
 * puddles. Enraged: more shots, faster summons, more and longer-lasting puddles.
 */
function bigZombie(state: RoomState, e: Enemy): void {
  chase(state, e);
  const p = state.player;
  if (--e.timer <= 0) {
    const aim = Math.atan2(p.y - e.y, p.x - e.x);
    const n = e.enraged ? 5 : 3;
    for (let i = 0; i < n; i++) enemyShot(state, e, aim + (i - (n - 1) / 2) * SPREAD, ENEMY_SHOT_SPEED);
    e.timer = BIG_ZOMBIE_FIRE;
  }
  e.timer2 = (e.timer2 ?? BIG_ZOMBIE_SUMMON) - 1;
  if (e.timer2 <= 0) {
    e.timer2 = e.enraged ? BIG_ZOMBIE_SUMMON_ENRAGED : BIG_ZOMBIE_SUMMON;
    const alive = state.enemies.filter((o) => o.kind === 'tinyZombie').length;
    if (alive < BIG_ZOMBIE_MAX_TINY) {
      const r = ENEMY.tinyZombie.radius;
      const side = rand(state) < 0.5 ? -1 : 1;
      const x = clamp(e.x + side * (radiusOf(e) + r + 2), TILE + r, ROOM_W - TILE - r);
      spawnEnemy(state, 'tinyZombie', x, clamp(e.y, TILE + r, ROOM_H - TILE - r));
    }
  }
  e.timer3 = (e.timer3 ?? BIG_ZOMBIE_GOO) - 1;
  if (e.timer3 > 0) return;
  e.timer3 = BIG_ZOMBIE_GOO;
  const blobs = e.enraged ? 3 : 2;
  for (let i = 0; i < blobs; i++) {
    const angle = rand(state) * Math.PI * 2;
    const dist = rand(state) * SPIT_SPREAD;
    state.hazards.push({
      id: state.nextId++,
      kind: 'spit',
      x: clamp(p.x + Math.cos(angle) * dist, TILE + PUDDLE_RADIUS, ROOM_W - TILE - PUDDLE_RADIUS),
      y: clamp(p.y + Math.sin(angle) * dist, TILE + PUDDLE_RADIUS, ROOM_H - TILE - PUDDLE_RADIUS),
      radius: PUDDLE_RADIUS,
      warn: SPIT_WARN,
      ttl: 1,
      damage: 0,
      puddleTtl: e.enraged ? PUDDLE_TTL_ENRAGED : PUDDLE_TTL,
    });
  }
}

const DART_RADIUS = 2;
const AIM: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** Each dart trap on its beat shoots a dart from just outside its tile, straight along its direction. */
function fireDarts(state: RoomState): void {
  for (const b of state.blocks) {
    if (b.kind !== 'turret' || !b.dir || !turretFires(b, state.tick)) continue;
    const [dx, dy] = AIM[b.dir];
    const reach = TILE / 2 + DART_RADIUS + 1;
    state.enemyBullets.push({
      id: state.nextId++,
      x: b.col * TILE + TILE / 2 + dx * reach,
      y: b.row * TILE + TILE / 2 + dy * reach,
      vx: dx * DART_SPEED,
      vy: dy * DART_SPEED,
      ttl: Math.round((DART_RANGE / DART_SPEED) * TICK_RATE),
      radius: DART_RADIUS,
      damage: 1,
      pierce: 0,
      hits: [],
      look: 'dart',
    });
  }
}

/** Stands still and fires one bullet at the player every SHOOTER_DELAY ticks. */
function shoot(state: RoomState, e: Enemy): void {
  if (--e.timer > 0) return;
  const p = state.player;
  enemyShot(state, e, Math.atan2(p.y - e.y, p.x - e.x), ENEMY_SHOT_SPEED);
  e.timer = SHOOTER_DELAY;
}

function enemyShot(state: RoomState, e: Enemy, angle: number, speed: number): Bullet {
  const bullet: Bullet = {
    id: state.nextId++,
    x: e.x,
    y: e.y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    ttl: Math.round((ENEMY_SHOT_RANGE / speed) * TICK_RATE),
    radius: ENEMY_SHOT_RADIUS,
    damage: 1,
    pierce: 0,
    hits: [],
  };
  state.enemyBullets.push(bullet);
  return bullet;
}

/** An enemy bullet touching the player is used up; it hurts only when the player is not invulnerable. */
function hitPlayer(state: RoomState, stats: Stats): void {
  const p = state.player;
  state.enemyBullets = state.enemyBullets.filter((b) => {
    if (Math.hypot(b.x - p.x, b.y - p.y) >= b.radius + PLAYER_RADIUS) return true;
    hurt(p, b.damage, stats);
    return false;
  });
}

/**
 * Walks at the player; stops when touching. Around blocks it follows the room's flow field
 * and slides along them instead of walking through.
 */
function chase(state: RoomState, e: Enemy, speed = ENEMY[e.kind].speed, nav: Nav | null = null): void {
  if (touching(e, state)) return;
  const goal = nav ? waypoint(nav.field, nav.obstacles, e, state.player, radiusOf(e)) : state.player;
  const dx = goal.x - e.x, dy = goal.y - e.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return;
  const travel = Math.min(speed * DT, dist);
  if (nav) moveBody(e, (dx / dist) * travel, (dy / dist) * travel, radiusOf(e), nav.obstacles);
  else {
    e.x += (dx / dist) * travel;
    e.y += (dy / dist) * travel;
  }
}

/** Flies in a straight line, bounces off walls, picks a new random direction every BAT_TURN_TICKS. */
function flutter(state: RoomState, e: Enemy): void {
  if (--e.timer <= 0) {
    turn(state, e);
    e.timer = BAT_TURN_TICKS;
  }
  const r = radiusOf(e);
  e.x += e.vx * DT;
  e.y += e.vy * DT;
  const minX = TILE + r, maxX = ROOM_W - TILE - r, minY = TILE + r, maxY = ROOM_H - TILE - r;
  if (e.x < minX) { e.x = minX; e.vx = Math.abs(e.vx); }
  if (e.x > maxX) { e.x = maxX; e.vx = -Math.abs(e.vx); }
  if (e.y < minY) { e.y = minY; e.vy = Math.abs(e.vy); }
  if (e.y > maxY) { e.y = maxY; e.vy = -Math.abs(e.vy); }
}

/** Points the enemy in a random direction at its kind's speed. */
function turn(state: RoomState, e: Enemy): void {
  const angle = rand(state) * Math.PI * 2;
  e.vx = Math.cos(angle) * ENEMY[e.kind].speed;
  e.vy = Math.sin(angle) * ENEMY[e.kind].speed;
}

/** Contact damage. Enemies frozen by grace do not hurt. */
function touchPlayer(state: RoomState, frozen: boolean, stats: Stats): void {
  const p = state.player;
  if (frozen || !state.enemies.some((e) => !e.air && touching(e, state))) return;
  hurt(p, CONTACT_DAMAGE, stats);
}
