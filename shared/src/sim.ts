import {
  BAT_TURN_TICKS,
  BIG_ZOMBIE_FIRE,
  BIG_ZOMBIE_GOO,
  BIG_ZOMBIE_SUMMON,
  BOSS_BURST,
  CHARGER_REST,
  CONTACT_DAMAGE,
  DART_RANGE,
  DART_SPEED,
  DEMON_RAIN_EVERY,
  KING_FAN_EVERY,
  CROC_FAN_EVERY,
  FORGE_RING,
  GOLEM_INK,
  GOLEM_SHED,
  LIBRARIAN_CALL,
  LIBRARIAN_EVERY,
  RAT_RING,
  RAT_SUMMON,
  RAGE_FIRE,
  RAGE_TICKS,
  SHARD_ANGLE,
  SHARD_DAMAGE,
  SHARD_TTL,
  DOC_THROW,
  CHORTB_REST,
  NECRO_RING_EVERY,
  NECRO_SUMMON,
  QUEEN_CHARGE,
  QUEEN_SPIT,
  QUEEN_TRAIL,
  CHORT_REST,
  MUD_SUBMERGED,
  SHAMAN_EVERY,
  DEMON_RING_EVERY,
  DODGE_GRACE,
  REVIVE_HP,
  REVIVE_INVULN,
  DT,
  ENEMY,
  ENEMY_COUNT,
  ENEMY_SHOT_SPEED,
  HOMING_RANGE,
  HOMING_TURN,
  INVULN_TICKS,
  OGRE_LEAP_EVERY,
  OGRE_REST,
  PLAYER_RADIUS,
  PUDDLE_TTL,
  PUMPKIN_SHOTS,
  ROOM_H,
  ROOM_W,
  SHIELD_RECHARGE,
  SHOOTER_DELAY,
  SKELETON_FIRE,
  SKELETON_TURN,
  SLUG_TRAIL_EVERY,
  SPAWN_MIN_DISTANCE,
  SPIKE_DAMAGE,
  SPREAD,
  TICK_RATE,
  TILE,
  VAMPIRE_COOLDOWN,
  VAMPIRE_HITS,
  isBoss,
} from './constants';
import { blastBlocks, blocksShots, hitBlock, onSpikes, tileRect, turretFires, walkObstacles } from './blocks';
import {
  BOOMERANG_RETURN,
  CHARGE_TICKS,
  ROCKET_ACCEL,
  ROCKET_MAX,
  ROCKET_START,
  rocketTicks,
  WAVE_DAMAGE,
  WAVE_RADIUS,
  WAVE_SHOVE,
  WAVE_SPEED,
  explode,
  isBlast,
  fireBeam,
  steerBoomerangs,
  stepBeams,
  type Beam,
  type ShotWorld,
} from './shots';
import { arcFrom, strikeEnemy, tickFx } from './combat';
import { KILL_CHAIN_PASSES, killEffects, orbitStep } from './floorperks';
import { afterHurt, effDamage, isMoving, slowNear, speedOf, tickPlayer, THORNS_DAMAGE } from './perks';
import { createRng, rand } from './rng';
import { Bullet, Dir, Enemy, EnemyKind, Hazard, Input, Obstacle, Player, RoomState, Stats } from './types';
import { touching, navFor, actEnemies, separate, shielded, enemyShot, hitPlayer, turn } from './enemies';

/** Non-finite components become 0; vectors longer than 1 are scaled to length 1. */
function sanitise(x: number, y: number): { x: number; y: number } {
  const sx = Number.isFinite(x) ? x : 0;
  const sy = Number.isFinite(y) ? y : 0;
  const len = Math.hypot(sx, sy);
  return len > 1 ? { x: sx / len, y: sy / len } : { x: sx, y: sy };
}

export function clamp(v: number, min: number, max: number): number {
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
  if (kind === 'shooter' || kind === 'escriba') e.timer = SHOOTER_DELAY / 2;
  if (kind === 'charger') e.timer = CHARGER_REST;
  if (isBoss(kind)) e.timer = BOSS_BURST;
  if (kind === 'kingBoss') e.timer3 = KING_FAN_EVERY;
  if (kind === 'demon' || kind === 'kingBoss') {
    e.timer = DEMON_RING_EVERY;
    e.timer2 = DEMON_RAIN_EVERY;
  }
  if (kind === 'crocodilo' || kind === 'forjador') e.timer3 = kind === 'crocodilo' ? CROC_FAN_EVERY : FORGE_RING;
  if (kind === 'ratKing') {
    e.timer = RAT_RING;
    e.timer2 = RAT_SUMMON;
  }
  if (kind === 'bibliotecario') {
    e.timer = LIBRARIAN_EVERY;
    e.timer2 = LIBRARIAN_CALL;
  }
  if (kind === 'golemLivros') {
    e.timer = GOLEM_INK;
    e.timer2 = GOLEM_SHED;
  }
  if (kind === 'ogre' || kind === 'crocodilo' || kind === 'forjador') {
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
  tickPlayer(p, isMoving(input.moveX, input.moveY));
  // Burn and poison hurt monsters over time; a body shoved by a hit slides on. (Deaths are counted below, with the shots'.)
  for (const e of state.enemies) {
    if (e.fx) tickFx(e.fx, (d) => { e.hp -= d; });
    if (e.kx || e.ky) slide(e, state);
  }

  applyMove(p, input, speedOf(p, stats), walkObstacles(state.blocks));

  // Rocks and crates stop shots; the player's shots wear crates down.
  const solid = state.blocks.filter((b) => blocksShots(b.kind));
  const shotRects = solid.map(tileRect);
  const world = floorWorld(state, stats, shotRects);
  const nextId = () => state.nextId++;
  fireShots(state, p, input, stats, state.bullets, state.beams, world);
  // A pierced enemy is no longer a target: the shot goes on to the next one.
  steerBullets(state.bullets, (b) => state.enemies.filter((e) => !e.air && !b.hits.includes(e.id)));
  state.bullets = steerBoomerangs(state.bullets, () => p);
  const popped: Bullet[] = [];
  state.bullets = moveBullets(state.bullets, shotRects, (i, b) => { if (!isBlast(b)) hitBlock(solid[i], b.damage); },
    (b) => {
      if (isBlast(b)) explode(b, world, state.beams, nextId);
      else if (b.pop) popped.push(...popShards(b, nextId));
    });
  state.bullets.push(...popped);
  // Sound waves wipe the monsters' bullets they roll over.
  if (state.bullets.some((b) => b.kind === 'onda')) {
    const waves = state.bullets.filter((b) => b.kind === 'onda');
    state.enemyBullets = state.enemyBullets.filter((e) => !waves.some((w) => Math.hypot(e.x - w.x, e.y - w.y) < w.radius + e.radius));
  }
  hitEnemies(state, stats, world);
  orbitStep(state, stats);
  state.beams = stepBeams(state.beams, world, nextId);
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
  if (stats.slowBullets > 0) slowNear(state.enemyBullets, p);
  state.enemyBullets = moveBullets(state.enemyBullets, shotRects);
  if (p.invuln > 0) p.invuln--;
  // Telegraphed area hits resolve first: they are the big ones the player was warned about.
  stepHazards(state, stats);
  touchPlayer(state, frozen, stats);
  if (onSpikes(state.blocks, p.x, p.y, state.tick, state.trapsOff === true)) hurt(p, SPIKE_DAMAGE, stats, state);
  hitPlayer(state, stats);
  if (p.hurtFlag) {
    afterHurt(p, stats, {
      bullets: (list) => { state.bullets.push(...list); },
      eraseBullets: () => { state.enemyBullets = []; },
      freezeMonsters: (ticks) => { state.grace = Math.max(state.grace, ticks); },
      nextId: () => state.nextId++,
      proc: (name) => { state.events?.push({ t: 'proc', name, x: p.x, y: p.y }); },
    });
  }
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
    hit: (key, damage, _repeat, extra) => {
      const e = state.enemies.find((x) => x.id === key);
      if (!e) return;
      strikeEnemy(state, e, damage, stats, extra ?? {});
      // A blast shoves away from its centre.
      if (extra?.via === 'blast' && extra.at && stats.knock > 0 && !isBoss(e.kind)) shove(e, e.x - extra.at.x, e.y - extra.at.y, stats.knock);
      // Arcs and circling bodies are not shots that "landed" for Vampiro.
      if (extra?.via === 'arc' || extra?.via === 'orbit') return;
      landedHit(state.player, stats);
      if (stats.shock > 0) arcFrom(state, e, damage, stats);
    },
    blast: (x, y, r) => blastBlocks(state.blocks, x, y, r),
    home: state.player,
  };
}

/**
 * Counts the fire cooldown down and, when aiming and ready, shoots: bullets go to `out`;
 * lasers and bolts strike at once through `world` and show in `beams`. The gas beam charges
 * while the aim is held and fires, on a full charge, when it is let go. A build's `shotCount`
 * fans every kind; `back` and `side` add directions; `echo` repeats the shot a moment later.
 */
export function fireShots(
  state: { nextId: number; rng: number },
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
  const beamKind = (stats.shot === 'laser' || stats.shot === 'raio') && beams && world ? stats.shot : undefined;
  const kind = stats.shot === 'bomba' || stats.shot === 'bumerangue' || stats.shot === 'lencol' || stats.shot === 'foguete' || stats.shot === 'onda'
    ? stats.shot : undefined;
  // A rocket starts slow and speeds up, a wave crawls: both still cover about the shot range.
  const speed = stats.shotSpeed * (kind === 'foguete' ? ROCKET_START : kind === 'onda' ? WAVE_SPEED : 1);
  const ttl = kind === 'foguete' ? rocketTicks(stats.range, stats.shotSpeed) : Math.round((stats.range / speed) * TICK_RATE);
  // A slipper comes back on its own: no bounce, no homing, no weaving; it goes through what it hits.
  const slipper = kind === 'bumerangue';

  /** One shot: every direction it goes, as bullets or beams. */
  const volley = (base: number) => {
    const damage = effDamage(p, stats);
    const chaotic = stats.rainbow > 0 || stats.chaosShot > 0;
    if (chaotic) p.shots = (p.shots ?? 0) + 1;
    // Rainbow cycles the elements shot by shot; chaos gives every shot a random trick.
    const trick: Trick | undefined = stats.chaosShot > 0 ? TRICKS[Math.floor(rand(state) * TRICKS.length)] : undefined;
    const el = stats.rainbow > 0 ? RAINBOW[(p.shots ?? 0) % RAINBOW.length] : trick && trick in ELEMENT_TRICK ? ELEMENT_TRICK[trick] : undefined;
    anglesOf(base, stats).forEach((angle, i) => {
      const crit = stats.crit > 0 && rand(state) < stats.crit;
      const dmg = damage * (crit ? 2 : 1) * (trick === 'big' ? 1.3 : 1);
      if (beamKind) {
        fireBeam(beamKind, p, angle, stats, world!, beams!, nextId, owner, { damage: dmg, crit, el });
        return;
      }
      out.push({
        id: state.nextId++,
        x: p.x,
        y: p.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        ttl,
        radius: kind === 'onda' ? Math.max(WAVE_RADIUS, stats.shotSize * 3) : stats.shotSize * (trick === 'big' ? 1.8 : 1),
        damage: kind === 'onda' ? dmg * WAVE_DAMAGE : dmg,
        pierce: slipper || kind === 'onda' ? 1 : trick === 'pierce' ? 1 : stats.pierce,
        hits: [],
        ...(kind ? { kind } : {}),
        ...(!slipper && (stats.bounce > 0 || trick === 'bounce') ? { bounces: Math.max(stats.bounce, trick === 'bounce' ? 1 : 0) } : {}),
        ...(!slipper && kind !== 'onda' && (stats.homing > 0 || trick === 'homing') ? { homing: HOMING_TURN } : {}),
        ...(crit ? { crit } : {}),
        ...(el ? { el } : {}),
        ...(kind === 'foguete' ? { accel: stats.shotSpeed * ROCKET_ACCEL, vmax: stats.shotSpeed * ROCKET_MAX } : {}),
        ...(!kind || kind === 'lencol' ? (stats.pop > 0 ? { pop: true } : {}) : {}),
        ...(!slipper && stats.wobble > 0 ? { curve: i % 2 === 0 ? WOBBLE_CURVE : -WOBBLE_CURVE, flip: WOBBLE_FLIP } : {}),
      });
    });
  };

  // Eco: the repeat of the last shot comes due, from where the player stands now.
  if (p.echo && --p.echo.t <= 0) {
    const { ax, ay } = p.echo;
    p.echo = undefined;
    if (stats.echo > 0 && stats.shot !== 'botijao') volley(Math.atan2(ay, ax));
  }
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
    const damage = effDamage(p, stats);
    anglesOf(Math.atan2(p.chargeY ?? 0, p.chargeX ?? 1), stats).forEach((angle) => {
      const crit = stats.crit > 0 && rand(state) < stats.crit;
      fireBeam('botijao', p, angle, stats, world, beams, nextId, owner, { damage: damage * (crit ? 2 : 1), crit });
    });
    p.fireCooldown = cooldownOf(p, stats);
    return;
  }
  // A charge left from another shot item (swapped while holding the aim) is dropped.
  if (p.charge) p.charge = 0;
  if (len === 0 || p.fireCooldown > 0) return;
  volley(Math.atan2(aim.y, aim.x));
  if (stats.echo > 0) p.echo = { t: ECHO_DELAY, ax: aim.x, ay: aim.y };
  p.fireCooldown = cooldownOf(p, stats);
}

/** Every direction one shot goes: the aim fanned by `shotCount`, a fan behind (back) and two single shots to the sides (side). */
export function anglesOf(base: number, stats: Pick<Stats, 'shotCount' | 'spread' | 'back' | 'side'>): number[] {
  const n = stats.shotCount;
  const fan = (a: number) => Array.from({ length: n }, (_, i) => a + (i - (n - 1) / 2) * stats.spread);
  const out = fan(base);
  if (stats.back > 0) out.push(...fan(base + Math.PI));
  if (stats.side > 0) out.push(base + Math.PI / 2, base - Math.PI / 2);
  return out;
}

/** What a chaotic shot (Dado de 20 Lados) may become: a piercing, bouncing, homing, bigger or elemental shot. */
export type Trick = 'pierce' | 'bounce' | 'homing' | 'big' | 'fire' | 'ice' | 'poison' | 'shock';
const TRICKS: readonly Trick[] = ['pierce', 'bounce', 'homing', 'big', 'fire', 'ice', 'poison', 'shock'];
const ELEMENT_TRICK: Partial<Record<Trick, 'fire' | 'ice' | 'poison' | 'shock'>> = { fire: 'fire', ice: 'ice', poison: 'poison', shock: 'shock' };
/** The elements a rainbow cycles through. */
const RAINBOW: readonly ('fire' | 'ice' | 'poison' | 'shock')[] = ['fire', 'ice', 'poison', 'shock'];

/** Eco: ticks between a shot and its repeat. Wobble: how hard a bullet turns (rad/s) and how often it swaps sides (ticks). */
export const ECHO_DELAY = 6;
export const WOBBLE_CURVE = 3;
export const WOBBLE_FLIP = 6;
/** Pipoca: a bullet that ends bursts into four, flying this fast (px/s) for this long (ticks), with this share of the damage. */
export const POP_SPEED = 110;
export const POP_TTL = 9;
export const POP_DAMAGE = 0.5;

/** The four small shots a popping bullet bursts into at its end. */
export function popShards(b: Bullet, nextId: () => number): Bullet[] {
  const base = Math.atan2(b.vy, b.vx) + Math.PI / 4;
  return [0, 1, 2, 3].map((k) => ({
    id: nextId(), x: b.x, y: b.y,
    vx: Math.cos(base + (k * Math.PI) / 2) * POP_SPEED, vy: Math.sin(base + (k * Math.PI) / 2) * POP_SPEED,
    ttl: POP_TTL, radius: b.radius * 0.7, damage: b.damage * POP_DAMAGE, pierce: 0, hits: [], shard: true,
    ...(b.el ? { el: b.el } : {}),
  }));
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
    // A rocket speeds up.
    if (b.accel && b.vmax) {
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 0 && sp < b.vmax) {
        const k = Math.min(b.vmax, sp + b.accel * DT) / sp;
        b.vx *= k;
        b.vy *= k;
      }
    }
    // A weaving or curving bullet turns a little every tick.
    if (b.curve) {
      b.age = (b.age ?? 0) + 1;
      if (b.flip && b.age % b.flip === 0) b.curve = -b.curve;
      const c = Math.cos(b.curve * DT), s = Math.sin(b.curve * DT);
      const vx = b.vx * c - b.vy * s;
      b.vy = b.vx * s + b.vy * c;
      b.vx = vx;
    }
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
  const shards: Bullet[] = [];
  state.bullets = state.bullets.filter((b) => {
    const target = state.enemies.find((e) =>
      !e.air && !b.hits.includes(e.id) && Math.hypot(e.x - b.x, e.y - b.y) < b.radius + radiusOf(e));
    if (!target) return true;
    // A firecracker or a rocket goes off on the first enemy it touches; its blast does the damage.
    if (isBlast(b)) {
      explode(b, world, state.beams, () => state.nextId++);
      return false;
    }
    // A brute's shield eats the bullet (lasers, bolts and blasts are not stopped by it).
    if (target.kind === 'brute' && shielded(target, b)) {
      target.blockedAt = state.tick;
      return false;
    }
    // A sound wave hits like a blast (it shatters ice) and shoves hard.
    strikeEnemy(state, target, b.damage, stats, { via: b.kind === 'onda' ? 'blast' : 'bullet', el: b.el, crit: b.crit });
    landedHit(state.player, stats);
    if (stats.shock > 0) arcFrom(state, target, b.damage, stats);
    const knock = b.kind === 'onda' ? WAVE_SHOVE + stats.knock : stats.knock;
    if (knock > 0 && !isBoss(target.kind)) shove(target, b.vx, b.vy, knock);
    if (stats.split > 0) shards.push(...shardsOf(b, () => state.nextId++, target.id));
    if (b.pierce <= 0) return false;
    b.hits.push(target.id);
    return true;
  });
  state.bullets.push(...shards);
  // A pumpkin bursts into a ring of shots as it dies; every kill counts for the build's kill triggers.
  // A kill's own blast can kill more: go round again until nobody new has died (a chain of a few links at most).
  const reaped = new Set<Enemy>();
  for (let pass = 0; pass < KILL_CHAIN_PASSES; pass++) {
    const dead = state.enemies.filter((e) => e.hp <= 0 && !reaped.has(e));
    if (dead.length === 0) break;
    for (const e of dead) {
      reaped.add(e);
      if (e.kind === 'pumpkin') {
        for (let i = 0; i < PUMPKIN_SHOTS; i++) enemyShot(state, e, (i * 2 * Math.PI) / PUMPKIN_SHOTS, ENEMY_SHOT_SPEED);
      }
      killEffects(state, e, stats);
    }
  }
  state.enemies = state.enemies.filter((e) => e.hp > 0);
}

export const radiusOf = (e: Enemy) => ENEMY[e.kind].radius;

/** How fast a hit's shove fades each tick, and the shove a hit gives (px per tick per point of knock). */
const SHOVE_FADE = 0.7;
const SHOVE_PER_KNOCK = 1.1;

/** A hit shoves a monster along the shot's direction (bosses never move). */
function shove(e: Enemy, vx: number, vy: number, knock: number): void {
  const len = Math.hypot(vx, vy);
  if (len === 0) return;
  e.kx = (e.kx ?? 0) + (vx / len) * knock * SHOVE_PER_KNOCK;
  e.ky = (e.ky ?? 0) + (vy / len) * knock * SHOVE_PER_KNOCK;
}

/** One tick of a shove: the monster moves, stopped by walls and blocks. */
function slide(e: Enemy, state: RoomState): void {
  moveBody(e, e.kx ?? 0, e.ky ?? 0, radiusOf(e), walkObstacles(state.blocks));
  e.kx = (e.kx ?? 0) * SHOVE_FADE;
  e.ky = (e.ky ?? 0) * SHOVE_FADE;
  if (Math.abs(e.kx) < 0.05 && Math.abs(e.ky) < 0.05) {
    e.kx = 0;
    e.ky = 0;
  }
}

/** Bosses enter their second phase once, the tick their health first drops to half. */
function enrage(state: RoomState): void {
  for (const e of state.enemies) {
    if (!e.enraged && (isBoss(e.kind) || e.kind === 'orc') && e.hp <= (e.maxHp ?? ENEMY[e.kind].hp) / 2) e.enraged = true;
  }
}

/**
 * The one way a player loses health: nothing while invulnerable, otherwise the damage
 * and a fresh invulnerability window. Returns whether health went down.
 */
export function hurt(p: Player, damage: number, stats: Stats, rng?: { rng: number }): boolean {
  if (p.invuln > 0) return false;
  // Dodge: a chance to ignore the hit altogether (a moment of grace, no recharge, no damage).
  if (stats.dodge > 0 && rng && rand(rng) < stats.dodge) {
    p.invuln = DODGE_GRACE;
    return false;
  }
  p.invuln = INVULN_TICKS + stats.iframes;
  // Any hit, blocked or not, restarts the shield's recharge.
  if (stats.shield > 0) p.shieldTimer = SHIELD_RECHARGE;
  if (stats.shield > 0 && p.shield === 1) {
    p.shield = 0;
    return false;
  }
  // Blue hearts take the hit first.
  let dmg = damage;
  if ((p.armor ?? 0) > 0) {
    const soak = Math.min(p.armor!, dmg);
    p.armor = p.armor! - soak;
    dmg -= soak;
  }
  p.hp = Math.max(0, p.hp - dmg);
  p.taken = (p.taken ?? 0) + 1;
  p.hurtFlag = 1;
  if (p.growth) p.growth = 0;
  // Once per run a build with a revive comes back with a heart and a long moment of grace.
  if (p.hp <= 0 && stats.revive > 0 && !p.revived) {
    p.revived = true;
    p.hp = Math.min(REVIVE_HP, stats.maxHp);
    p.invuln = REVIVE_INVULN;
    p.hurtFlag = 2;
  }
  if (stats.rage > 0) p.rage = RAGE_TICKS;
  return true;
}

/** Ticks between shots: the item-built delay, shorter while Casca de Cebola's rage lasts (never under 4). */
export function cooldownOf(p: Player, stats: Stats): number {
  return (p.rage ?? 0) > 0 ? Math.max(4, stats.fireDelay - RAGE_FIRE) : stats.fireDelay;
}

/** A landed shot splits into two shards off its line (Estilhaço de Vidro); shards never split again. */
export function shardsOf(b: Bullet, nextId: () => number, targetId: number | string): Bullet[] {
  if (b.shard || b.kind) return [];
  const speed = Math.hypot(b.vx, b.vy), base = Math.atan2(b.vy, b.vx);
  return [-1, 1].map((side) => ({
    ...b,
    id: nextId(),
    vx: Math.cos(base + side * SHARD_ANGLE) * speed,
    vy: Math.sin(base + side * SHARD_ANGLE) * speed,
    ttl: SHARD_TTL,
    radius: b.radius * 0.7,
    damage: b.damage * SHARD_DAMAGE,
    pierce: 0,
    hits: [targetId],
    shard: true,
  }));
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
  if ((p.rage ?? 0) > 0) p.rage = (p.rage ?? 0) - 1;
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
    if (h.damage > 0 && Math.hypot(h.x - p.x, h.y - p.y) < h.radius + PLAYER_RADIUS) hurt(p, h.damage, stats, state);
    if (--h.ttl > 0) return true;
    // A spit blob leaves a puddle where it lands; a flask, a burning one that lasts until the room is cleared.
    if (h.kind === 'spit' || h.kind === 'flask') {
      landed.push({ id: state.nextId++, kind: h.kind === 'spit' ? 'puddle' : 'trail', x: h.x, y: h.y, radius: h.radius, warn: 0, ttl: h.puddleTtl ?? PUDDLE_TTL, damage: 1 });
    }
    return false;
  });
  state.hazards.push(...landed);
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


/** Contact damage. Enemies frozen by grace do not hurt. */
function touchPlayer(state: RoomState, frozen: boolean, stats: Stats): void {
  const p = state.player;
  if (frozen || !state.enemies.some((e) => !e.air && !(e.fx?.frozen) && touching(e, state))) return;
  // Thorns: whoever hurt the player takes it back.
  if (hurt(p, CONTACT_DAMAGE, stats, state) && stats.thorns > 0) {
    for (const e of state.enemies) if (!e.air && touching(e, state)) strikeEnemy(state, e, stats.thorns * THORNS_DAMAGE * 2, stats, { via: 'orbit' });
  }
}
