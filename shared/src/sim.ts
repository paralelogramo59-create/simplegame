import {
  BARREL_ENEMY_DAMAGE,
  BARREL_PLAYER_DAMAGE,
  BARREL_RADIUS,
  BAT_TURN_TICKS,
  CHARGER_REST,
  CLEAR_SPEED_BOOST,
  CONTACT_DAMAGE,
  CRATE_COIN_CHANCE,
  CRATE_HEART_CHANCE,
  CRATE_PEST_CHANCE,
  DART_ENEMY_DAMAGE,
  DART_RANGE,
  DART_SPEED,
  ELITE_HP_SCALE,
  ENEMY_SPIKE_COOLDOWN,
  ENEMY_SPIKE_DAMAGE,
  OIL_BURN_RADIUS,
  OIL_BURN_TTL,
  PIT_SHOVE_MIN,
  RAGE_FIRE,
  RAGE_TICKS,
  RUNE_COOLDOWN,
  SHARD_ANGLE,
  SHARD_DAMAGE,
  SHARD_TTL,
  DOC_THROW,
  CHORT_REST,
  MUD_SUBMERGED,
  SHAMAN_EVERY,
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
  TICK_RATE,
  TILE,
  VAMPIRE_COOLDOWN,
  VAMPIRE_HITS,
  VENT_DAMAGE,
  VENT_ENEMY_DAMAGE,
  WAVE_WARN,
  WEB_SLOW,
  isBoss,
} from './constants';
import {
  blastBlocks, blocksShots, blocksWalk, burnWebBlock, freeSpot, hasActiveButton, hitBlock, igniteOilBlock,
  onBlockKind, onOil, onPit, onSpikes, onVent, onWater, onWeb, tileRect, turretFires, walkObstacles,
  type BrokenBlock,
} from './blocks';
import {
  BLAST_TICKS,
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
import { BURN_TICKS, arcFrom, damageEnemy, strikeEnemy, tickFx } from './combat';
import { KILL_CHAIN_PASSES, LUCK_STEP, killEffects, orbitStep } from './floorperks';
import { afterHurt, effDamage, isMoving, slowNear, speedOf, tickPlayer, THORNS_DAMAGE } from './perks';
import { createRng, rand } from './rng';
import { Bullet, Dir, Enemy, EnemyKind, Hazard, Input, Obstacle, Player, RoomState, SpawnSpec, Stats } from './types';
import { touching, navFor, actEnemies, separate, shielded, enemyShot, hitPlayer, turn } from './enemies';
import { stepEnemyBullets } from './patterns';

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
  if (kind === 'slug') e.timer = SLUG_TRAIL_EVERY;
  if (kind === 'mud') {
    e.air = true;
    e.timer = MUD_SUBMERGED;
  }
  if (kind === 'shaman') e.timer = SHAMAN_EVERY;
  if (kind === 'chort') e.timer = CHORT_REST;
  if (kind === 'doc') e.timer = DOC_THROW / 2;
  if (kind === 'skeleton') {
    e.timer = SKELETON_FIRE;
    e.timer2 = SKELETON_TURN;
  }
  state.enemies.push(e);
  return e;
}

/** Spawns an enemy from a room spec, applying the room's health scale and any champion variant. */
export function spawnFromSpec(state: RoomState, s: SpawnSpec): Enemy {
  const e = spawnEnemy(state, s.kind, s.x, s.y);
  const scale = state.hpScale ?? 1;
  if (!isBoss(s.kind) && scale !== 1) {
    e.hp = Math.round(e.hp * scale);
    e.maxHp = e.hp;
  }
  if (s.elite && !isBoss(s.kind)) {
    e.elite = s.elite;
    const mul = s.elite === 'swift' ? 1.4 : ELITE_HP_SCALE;
    e.hp = Math.round(e.hp * mul);
    e.maxHp = e.hp;
  }
  return e;
}

/** Moves a player through paired Biblioteca teleport runes when standing on one off cooldown. */
function stepRunes(state: RoomState): void {
  const p = state.player;
  if ((p.warpCd ?? 0) > 0) p.warpCd = p.warpCd! - 1;
  if ((p.warpCd ?? 0) > 0) return;
  const runes = state.blocks.filter((b) => b.kind === 'rune');
  if (runes.length < 2) return;
  const idx = runes.findIndex((r) => Math.hypot(r.col * TILE + TILE / 2 - p.x, r.row * TILE + TILE / 2 - p.y) <= 6);
  if (idx < 0) return;
  const dest = runes[(idx + 1) % runes.length];
  const fromX = p.x, fromY = p.y;
  p.x = dest.col * TILE + TILE / 2;
  p.y = dest.row * TILE + TILE / 2;
  p.warpCd = RUNE_COOLDOWN;
  state.events?.push({ t: 'warp', x: fromX, y: fromY, toX: p.x, toY: p.y });
}

/** Processes broken props: barrel chain explosions, cracked rock treasure, crate drops, oil ignition and totem breaks. */
function handleBrokenBlocks(state: RoomState, initial: BrokenBlock[], stats: Stats): void {
  const queue = [...initial];
  let safety = 0;
  while (queue.length > 0 && safety++ < 48) {
    const item = queue.shift()!;
    const cx = item.col * TILE + TILE / 2, cy = item.row * TILE + TILE / 2;
    if (item.kind === 'barrel') {
      state.beams.push({
        id: state.nextId++, kind: 'blast', x1: cx, y1: cy, x2: cx, y2: cy,
        width: BARREL_RADIUS * 2, ttl: BLAST_TICKS, damage: 0, hits: [],
      });
      state.events?.push({ t: 'barrel', x: cx, y: cy });
      state.events?.push({ t: 'proc', name: 'BUM!', x: cx, y: cy });
      for (const e of state.enemies) {
        if (e.air || e.hp <= 0 || (e.hold ?? 0) > 0) continue;
        if (Math.hypot(e.x - cx, e.y - cy) < BARREL_RADIUS + radiusOf(e)) {
          strikeEnemy(state, e, BARREL_ENEMY_DAMAGE, stats, { via: 'blast', el: 'fire', at: { x: cx, y: cy } });
          if (!isBoss(e.kind)) shove(e, e.x - cx, e.y - cy, 2.5);
        }
      }
      if (Math.hypot(state.player.x - cx, state.player.y - cy) < BARREL_RADIUS * 0.75 + PLAYER_RADIUS) {
        hurt(state.player, BARREL_PLAYER_DAMAGE, stats, state);
      }
      queue.push(...blastBlocks(state.blocks, cx, cy, BARREL_RADIUS));
    } else if (item.kind === 'rock' && item.cracked) {
      state.events?.push({ t: 'cracked', x: cx, y: cy });
      state.events?.push({ t: 'proc', name: 'Tesouro!', x: cx, y: cy });
      state.pickups.push({ id: state.nextId++, kind: 'coin', x: cx - 5, y: cy });
      state.pickups.push({ id: state.nextId++, kind: 'coin', x: cx + 5, y: cy });
      state.pickups.push({ id: state.nextId++, kind: 'armor', x: cx, y: cy - 3 });
    } else if (item.kind === 'crate') {
      const luck = stats.luck * LUCK_STEP;
      const roll = rand(state);
      if (roll < CRATE_COIN_CHANCE + luck * 0.5) {
        state.pickups.push({ id: state.nextId++, kind: 'coin', x: cx, y: cy });
      } else if (roll < CRATE_COIN_CHANCE + CRATE_HEART_CHANCE + luck * 0.7) {
        state.pickups.push({ id: state.nextId++, kind: 'heart', x: cx, y: cy });
      } else if (!state.cleared && roll < CRATE_COIN_CHANCE + CRATE_HEART_CHANCE + CRATE_PEST_CHANCE) {
        const pest: EnemyKind = state.phase === 4 ? 'traca' : state.phase === 2 ? 'tinySlug' : 'tinyZombie';
        spawnEnemy(state, pest, cx, cy);
      }
    } else if (item.kind === 'oil') {
      state.hazards.push({ id: state.nextId++, kind: 'burnPool', x: cx, y: cy, radius: OIL_BURN_RADIUS, warn: 0, ttl: OIL_BURN_TTL, damage: 1 });
      // Chain ignition to orthogonally adjacent oil tiles.
      for (const [dc, dr] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
        const adj = state.blocks.find((b) => b.kind === 'oil' && b.col === item.col + dc && b.row === item.row + dr);
        if (adj) {
          const ign = igniteOilBlock(adj);
          if (ign) queue.push(ign);
        }
      }
    } else if (item.kind === 'totem') {
      state.events?.push({ t: 'proc', name: 'Escudo Quebrado!', x: cx, y: cy });
    }
  }
}

/** Beam weapons (laser, raio, botijao) damage breakable props at their endpoint and ignite oil / burn webs along their path. */
function beamBlockHits(state: RoomState, beams: readonly Beam[], stats: Stats, broken: BrokenBlock[]): void {
  const breakables = state.blocks.filter((b) => b.kind === 'crate' || b.kind === 'barrel' || b.kind === 'totem');
  for (const beam of beams) {
    if (beam.kind === 'blast') continue;
    for (const b of breakables) {
      if (b.kind === 'debris') continue;
      const o = tileRect(b);
      if (beam.x2 >= o.x - 1.5 && beam.x2 <= o.x + o.w + 1.5 && beam.y2 >= o.y - 1.5 && beam.y2 <= o.y + o.h + 1.5) {
        const res = hitBlock(b, Math.max(1, beam.damage));
        if (res) broken.push(res);
      }
    }
    const fiery = beam.kind === 'botijao' || stats.fire > 0;
    const spark = fiery || beam.kind === 'raio' || stats.shock > 0;
    if (!spark) continue;
    const len = Math.hypot(beam.x2 - beam.x1, beam.y2 - beam.y1);
    const steps = Math.max(1, Math.ceil(len / 8));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = beam.x1 + (beam.x2 - beam.x1) * t;
      const y = beam.y1 + (beam.y2 - beam.y1) * t;
      const oil = onOil(state.blocks, x, y);
      if (oil) {
        const ign = igniteOilBlock(oil);
        if (ign) broken.push(ign);
      }
      if (fiery) {
        const web = onBlockKind(state.blocks, x, y, 'web');
        if (web) burnWebBlock(web);
      }
    }
  }
}

/** Handles floor tile status/damage interactions for enemies and player each tick. */
function stepFloorTiles(state: RoomState, stats: Stats, broken: BrokenBlock[]): void {
  const trapsOff = state.trapsOff === true;
  const ventsOff = trapsOff || state.cleared;
  for (const e of state.enemies) {
    if ((e.spikeCd ?? 0) > 0) e.spikeCd = e.spikeCd! - 1;
    if (e.hp <= 0 || e.kind === 'bat' || e.air) continue;
    if (onWater(state.blocks, e.x, e.y)) (e.fx ??= {}).wet = Math.max(e.fx.wet ?? 0, 45);
    const oil = onOil(state.blocks, e.x, e.y);
    if (oil) {
      if ((e.fx?.burn ?? 0) > 0) {
        const ign = igniteOilBlock(oil);
        if (ign) broken.push(ign);
      } else {
        (e.fx ??= {}).oil = Math.max(e.fx.oil ?? 0, 60);
      }
    }
    if ((e.fx?.burn ?? 0) > 0) {
      const web = onBlockKind(state.blocks, e.x, e.y, 'web');
      if (web) burnWebBlock(web);
    }
    // Shoved or frightened ground monsters take spike damage.
    if (!isBoss(e.kind) && (e.spikeCd ?? 0) <= 0 && onSpikes(state.blocks, e.x, e.y, state.tick, trapsOff)) {
      if (Math.hypot(e.kx ?? 0, e.ky ?? 0) > 0.2 || (e.fx?.fear ?? 0) > 0) {
        damageEnemy(e, ENEMY_SPIKE_DAMAGE);
        e.spikeCd = ENEMY_SPIKE_COOLDOWN;
        state.events?.push({ t: 'proc', name: 'Espeto!', x: e.x, y: e.y });
      }
    }
    // Erupting flame vents burn and hurt ground monsters standing over them.
    if (!isBoss(e.kind) && (e.spikeCd ?? 0) <= 0 && onVent(state.blocks, e.x, e.y, state.tick, ventsOff)) {
      damageEnemy(e, VENT_ENEMY_DAMAGE);
      (e.fx ??= {}).burn = Math.max(e.fx.burn ?? 0, BURN_TICKS);
      e.spikeCd = 24;
    }
  }
  const p = state.player;
  if (onVent(state.blocks, p.x, p.y, state.tick, ventsOff)) hurt(p, VENT_DAMAGE, stats, state);
}

/** Reaps dead enemies, running death bursts (pumpkins, ice champions), champion loot and build kill triggers. */
function reapDead(state: RoomState, stats: Stats): void {
  const reaped = new Set<Enemy>();
  for (let pass = 0; pass < KILL_CHAIN_PASSES; pass++) {
    const dead = state.enemies.filter((e) => e.hp <= 0 && !reaped.has(e));
    if (dead.length === 0) break;
    for (const e of dead) {
      reaped.add(e);
      if (e.kind === 'pumpkin') {
        for (let i = 0; i < PUMPKIN_SHOTS; i++) enemyShot(state, e, (i * 2 * Math.PI) / PUMPKIN_SHOTS, ENEMY_SHOT_SPEED);
      }
      if (e.elite === 'ice') {
        for (let i = 0; i < 4; i++) {
          const b = enemyShot(state, e, (i * Math.PI) / 2 + Math.PI / 4, ENEMY_SHOT_SPEED * 0.8);
          b.look = 'ice';
        }
      }
      if (e.elite) {
        const spot = freeSpot(state.blocks, e.x, e.y);
        state.pickups.push({ id: state.nextId++, kind: rand(state) < 0.7 ? 'coin' : 'heart', ...spot });
      }
      killEffects(state, e, stats);
    }
  }
  state.enemies = state.enemies.filter((e) => e.hp > 0);
}

/** Telegraphs and materialises reinforcement waves (normal 2-wave rooms and ambush rooms). */
function stepWaves(state: RoomState): void {
  if (state.enemies.length > 0) return;
  if (state.pendingWave && state.pendingWave.length > 0) {
    if ((state.waveWarn ?? 0) <= 0) {
      // Nudge any pending spawn away from where the player currently stands so waves never pop on top of them.
      const p = state.player;
      state.pendingWave = state.pendingWave.map((s) => {
        if (Math.hypot(s.x - p.x, s.y - p.y) >= 28) return s;
        const spot = freeSpot(state.blocks, ROOM_W - s.x, ROOM_H - s.y);
        return { ...s, x: spot.x, y: spot.y };
      });
      state.waveWarn = WAVE_WARN;
      state.events?.push({ t: 'wave', x: ROOM_W / 2, y: ROOM_H / 2 });
      return;
    }
    if (--state.waveWarn! <= 0) {
      const next = state.pendingWave;
      state.pendingWave = undefined;
      for (const s of next) spawnFromSpec(state, s);
      state.grace = Math.max(state.grace, 10);
    }
    return;
  }
  if (state.ambush === 'wave1') {
    if (state.ambushNext && state.ambushNext.length > 0) {
      state.ambush = 'wave2';
      state.pendingWave = state.ambushNext;
      state.ambushNext = undefined;
      stepWaves(state);
    } else {
      state.ambush = 'done';
    }
  } else if (state.ambush === 'wave2') {
    state.ambush = 'done';
  }
}

export function step(state: RoomState, input: Input, stats: Stats): void {
  state.tick++;
  const p = state.player;
  if (p.hp <= 0) return;
  tickShield(p, stats);
  tickVampire(p);
  tickPlayer(p, isMoving(input.moveX, input.moveY));
  // Burn and poison hurt monsters over time; a body shoved by a hit slides on (and can fall into a pit).
  for (const e of state.enemies) {
    if (e.fx) tickFx(e.fx, (d) => { damageEnemy(e, d); });
    if (e.kx || e.ky) slide(e, state);
  }

  // Out-of-combat sprint in cleared, trap-free floor rooms; cobwebs slow walking.
  const safeToSprint = state.sprint === true && state.cleared && state.ambush !== 'waiting' && !hasActiveButton(state.blocks, state.trapsOff);
  let moveSpeed = speedOf(p, stats);
  if (safeToSprint) moveSpeed *= CLEAR_SPEED_BOOST;
  if (onWeb(state.blocks, p.x, p.y)) moveSpeed *= WEB_SLOW;
  applyMove(p, input, moveSpeed, walkObstacles(state.blocks));
  stepRunes(state);

  const broken: BrokenBlock[] = [];
  // Solid props stop shots; the player's shots wear crates, barrels and totems down.
  const solid = state.blocks.filter((b) => blocksShots(b.kind));
  const shotRects = solid.map(tileRect);
  const world = floorWorld(state, stats, shotRects, broken);
  const nextId = () => state.nextId++;
  const beamsBefore = state.beams.length;
  fireShots(state, p, input, stats, state.bullets, state.beams, world);
  if (state.beams.length > beamsBefore) beamBlockHits(state, state.beams.slice(beamsBefore), stats, broken);
  // A pierced enemy is no longer a target: the shot goes on to the next one.
  steerBullets(state.bullets, (b) => state.enemies.filter((e) => !e.air && !b.hits.includes(e.id)));
  state.bullets = steerBoomerangs(state.bullets, () => p);
  const popped: Bullet[] = [];
  state.bullets = moveBullets(state.bullets, shotRects, (i, b) => {
    if (isBlast(b)) return;
    const res = hitBlock(solid[i], b.damage);
    if (res) broken.push(res);
  },
    (b) => {
      if (isBlast(b)) explode(b, world, state.beams, nextId);
      else if (b.pop) popped.push(...popShards(b, nextId));
    });
  state.bullets.push(...popped);
  // Fire and shock bullets ignite oil slicks; fire bullets burn cobwebs away.
  for (const b of state.bullets) {
    const fiery = stats.fire > 0 || b.el === 'fire';
    const spark = fiery || stats.shock > 0 || b.el === 'shock';
    if (spark) {
      const oil = onOil(state.blocks, b.x, b.y);
      if (oil) {
        const ign = igniteOilBlock(oil);
        if (ign) broken.push(ign);
      }
    }
    if (fiery) {
      const web = onBlockKind(state.blocks, b.x, b.y, 'web');
      if (web) burnWebBlock(web);
    }
  }
  // Sound waves wipe the monsters' bullets they roll over.
  if (state.bullets.some((b) => b.kind === 'onda')) {
    const waves = state.bullets.filter((b) => b.kind === 'onda');
    state.enemyBullets = state.enemyBullets.filter((e) => !waves.some((w) => Math.hypot(e.x - w.x, e.y - w.y) < w.radius + e.radius));
  }
  hitEnemies(state, stats, world);
  orbitStep(state, stats);
  state.beams = stepBeams(state.beams, world, nextId);
  if (broken.length > 0) {
    handleBrokenBlocks(state, broken.splice(0), stats);
  }
  reapDead(state, stats);
  enrage(state);
  // Bosses' fire, blobs and puddles go with the boss; slug trails, flasks and ignited oil pools stay until the room is cleared.
  if (state.hazards.length > 0 && !state.enemies.some((e) => isBoss(e.kind))) {
    state.hazards = state.hazards.filter((h) => h.kind === 'trail' || h.kind === 'flask' || h.kind === 'burnPool');
  }
  const frozen = state.grace > 0;
  if (!frozen) {
    const nav = navFor(state);
    broken.push(...actEnemies(state, nav));
    separate(state, nav);
  }
  if (!state.trapsOff) fireDarts(state);
  // Enemy shots that home (the shaman's) turn toward the player.
  steerBullets(state.enemyBullets, () => [state.player]);
  if (stats.slowBullets > 0) slowNear(state.enemyBullets, p);
  stepEnemyBullets(state, shotRects);
  // Dart traps hit monsters in crossfire too.
  state.enemyBullets = state.enemyBullets.filter((b) => {
    if (b.look !== 'dart') return true;
    const hit = state.enemies.find((e) => !e.air && e.hp > 0 && Math.hypot(e.x - b.x, e.y - b.y) < b.radius + radiusOf(e));
    if (!hit) return true;
    damageEnemy(hit, DART_ENEMY_DAMAGE);
    return false;
  });
  if (p.invuln > 0) p.invuln--;
  // Telegraphed area hits resolve first: they are the big ones the player was warned about.
  stepHazards(state, stats);
  stepFloorTiles(state, stats, broken);
  if (broken.length > 0) handleBrokenBlocks(state, broken.splice(0), stats);
  reapDead(state, stats);
  touchPlayer(state, frozen, stats);
  if (onSpikes(state.blocks, p.x, p.y, state.tick, state.trapsOff === true)) hurt(p, SPIKE_DAMAGE, stats, state);
  hitPlayer(state, stats);
  if (p.hurtFlag) {
    afterHurt(p, stats, {
      bullets: (list) => { state.bullets.push(...list); },
      eraseBullets: () => { state.enemyBullets = []; },
      freezeMonsters: (ticks) => {
        state.grace = Math.max(state.grace, ticks);
        for (const e of state.enemies) if (!isBoss(e.kind)) (e.fx ??= {}).frozen = Math.max(e.fx.frozen ?? 0, ticks);
      },
      nextId: () => state.nextId++,
      proc: (name) => { state.events?.push({ t: 'proc', name, x: p.x, y: p.y }); },
    });
  }
  if (state.grace > 0) state.grace--;
  stepWaves(state);
  const wavePending = (state.pendingWave?.length ?? 0) > 0 || state.ambush === 'wave1' || state.ambush === 'wave2';
  state.cleared = state.enemies.length === 0 && !wavePending;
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
function floorWorld(state: RoomState, stats: Stats, blockers: Obstacle[], broken: BrokenBlock[]): ShotWorld {
  return {
    blockers,
    targets: state.enemies.filter((e) => !e.air).map((e) => ({ key: e.id, x: e.x, y: e.y, r: radiusOf(e) })),
    hit: (key, damage, _repeat, extra) => {
      const e = state.enemies.find((x) => x.id === key);
      // A boss gathering itself between stages soaks the hit up: no damage, no Vampiro, no arc.
      if (!e || (e.hold ?? 0) > 0) return;
      strikeEnemy(state, e, damage, stats, extra ?? {});
      // A blast shoves away from its centre.
      if (extra?.via === 'blast' && extra.at && stats.knock > 0 && !isBoss(e.kind)) shove(e, e.x - extra.at.x, e.y - extra.at.y, stats.knock);
      // Arcs and circling bodies are not shots that "landed" for Vampiro.
      if (extra?.via === 'arc' || extra?.via === 'orbit') return;
      landedHit(state.player, stats);
      if (stats.shock > 0) arcFrom(state, e, damage, stats);
    },
    blast: (x, y, r) => broken.push(...blastBlocks(state.blocks, x, y, r)),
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
  const volley = (base: number, weight = 1) => {
    const damage = effDamage(p, stats) * weight;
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
    if (stats.echo > 0 && stats.shot !== 'botijao') volley(Math.atan2(ay, ax), ECHO_DAMAGE);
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
/** The repeat of a shot hits this much as hard as the shot (a second full shot made one point of echo worth double the damage). */
export const ECHO_DAMAGE = 0.6;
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
    if (b.emerge) {
      // Born inside a wall, it comes out of it; once it is in the room the walls count for it too.
      if (outX || outY) return true;
      b.emerge = undefined;
    }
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
    // A boss gathering itself between stages soaks the shot up, whatever its pierce.
    if ((target.hold ?? 0) > 0) return false;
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

/** One tick of a shove: a ground non-boss monster shoved hard over a pit falls in; otherwise it slides, stopped by blocks. */
function slide(e: Enemy, state: RoomState): void {
  const kx = e.kx ?? 0, ky = e.ky ?? 0;
  const r = radiusOf(e);
  if (e.kind !== 'bat' && !e.air && !isBoss(e.kind) && Math.hypot(kx, ky) >= PIT_SHOVE_MIN) {
    const nx = clamp(e.x + kx, TILE + r, ROOM_W - TILE - r);
    const ny = clamp(e.y + ky, TILE + r, ROOM_H - TILE - r);
    const nonPit = state.blocks.filter((b) => blocksWalk(b.kind) && b.kind !== 'pit').map(tileRect);
    const blocked = nonPit.some((o) => nx + r > o.x && nx - r < o.x + o.w && ny + r > o.y && ny - r < o.y + o.h);
    if (!blocked && onPit(state.blocks, nx, ny)) {
      e.x = nx;
      e.y = ny;
      e.hp = 0;
      e.kx = 0;
      e.ky = 0;
      state.events?.push({ t: 'proc', name: 'No Buraco!', x: nx, y: ny });
      return;
    }
  }
  moveBody(e, kx, ky, r, walkObstacles(state.blocks));
  e.kx = kx * SHOVE_FADE;
  e.ky = ky * SHOVE_FADE;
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
  tryRevive(p, stats);
  if (stats.rage > 0) p.rage = RAGE_TICKS;
  return true;
}

/**
 * Once per run a build with a revive comes back from the dead with a heart and a long moment of grace
 * (and without the burn and poison that might have killed it). Returns whether it did.
 */
export function tryRevive(p: Player, stats: Stats): boolean {
  if (p.hp > 0 || stats.revive <= 0 || p.revived) return false;
  p.revived = true;
  p.hp = Math.min(REVIVE_HP, stats.maxHp);
  p.invuln = REVIVE_INVULN;
  p.hurtFlag = 2;
  p.fx = undefined;
  p.dot = 0;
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

/** Warnings count down; active hazards hurt a player inside them (and burnPool burns ground monsters too); spent ones are removed. */
export function stepHazards(state: RoomState, stats: Stats): void {
  const p = state.player;
  const landed: Hazard[] = [];
  state.hazards = state.hazards.filter((h) => {
    if (h.warn > 0) {
      h.warn--;
      return true;
    }
    if (h.damage > 0 && Math.hypot(h.x - p.x, h.y - p.y) < h.radius + PLAYER_RADIUS) hurt(p, h.damage, stats, state);
    if (h.kind === 'burnPool') {
      for (const e of state.enemies) {
        if (e.air || e.kind === 'bat' || e.hp <= 0 || (e.spikeCd ?? 0) > 0) continue;
        if (Math.hypot(h.x - e.x, h.y - e.y) < h.radius + radiusOf(e)) {
          damageEnemy(e, 1);
          (e.fx ??= {}).burn = Math.max(e.fx.burn ?? 0, BURN_TICKS);
          e.spikeCd = 18;
        }
      }
    }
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
