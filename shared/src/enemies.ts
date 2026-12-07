/** Enemy and boss behaviours: what each kind does on a tick of a room (sim.ts runs the tick). */
import {
  LAST_STAND_BURST, LAST_STAND_EVERY, LAST_STAND_RING, RAT_RING, RAT_RING_ENRAGED, RAT_SUMMON, RAT_SUMMON_ENRAGED, RAT_CAP, CROC_FAN_EVERY, CROC_FAN_SHOTS, FORGE_RING, FORGE_RING_ENRAGED,
  LIBRARIAN_EVERY, LIBRARIAN_EVERY_ENRAGED, LIBRARIAN_CALL, GOLEM_INK, GOLEM_INK_ENRAGED, GOLEM_SHED,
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
  KING_FAN_EVERY,
  KING_FAN_EVERY_ENRAGED,
  KING_FAN_SHOTS,
  KING_FAN_SHOTS_ENRAGED,
  NECRO_CAP,
  NECRO_CAP_ENRAGED,
  NECRO_SKELETON_HP,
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
  ENEMY_SHOT_RADIUS,
  ENEMY_SHOT_RANGE,
  ENEMY_SHOT_SPEED,
  FIRE_COUNT,
  FIRE_COUNT_ENRAGED,
  FIRE_DAMAGE,
  FIRE_RADIUS,
  FIRE_SPREAD,
  FIRE_WARN,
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
  ROOM_COLS,
  ROOM_H,
  ROOM_W,
  SHOOTER_DELAY,
  SKELETON_FIRE,
  SKELETON_TURN,
  SLAM_DAMAGE,
  SLAM_RADIUS,
  SLAM_SHOTS,
  SLUG_TRAIL_EVERY,
  SPIT_SPREAD,
  SPIT_WARN,
  SPREAD,
  SPREAD_WIDE,
  TICK_RATE,
  TILE,
  TRAIL_RADIUS,
  TRAIL_TTL,
  isBoss,
} from './constants';
import { clearLine, flowField, pushOut, walkObstacles, waypoint } from './blocks';
import { grazed, grazeReach } from './floorperks';
import { rand } from './rng';
import { Bullet, Enemy, EnemyKind, Obstacle, RoomState, Stats } from './types';
import { clamp, spawnEnemy, moveBody, radiusOf, hurt } from './sim';

export function touching(e: Enemy, state: RoomState): boolean {
  return Math.hypot(e.x - state.player.x, e.y - state.player.y) < radiusOf(e) + PLAYER_RADIUS;
}

/** How ground enemies get around a room's blocks this tick: null when nothing stops walking. */
export interface Nav {
  /** Steps from the player's tile (see flowField). */
  field: number[];
  obstacles: Obstacle[];
}

export function navFor(state: RoomState): Nav | null {
  const obstacles = walkObstacles(state.blocks);
  return obstacles.length > 0 ? { field: flowField(state.blocks, state.player), obstacles } : null;
}

export function actEnemies(state: RoomState, nav: Nav | null): void {
  const p = state.player;
  for (const e of state.enemies) {
    const fx = e.fx;
    // A frozen monster does nothing; a frightened one runs from the player and does not attack.
    if (fx && (fx.frozen ?? 0) > 0) continue;
    if (fx && (fx.fear ?? 0) > 0) {
      flee(e, p, nav);
      continue;
    }
    const x0 = e.x, y0 = e.y;
    actOne(state, e, nav);
    // Slowed by ice: a monster covers half the ground it meant to.
    if (fx && (fx.ice ?? 0) > 0) {
      e.x = x0 + (e.x - x0) * ICE_SLOW;
      e.y = y0 + (e.y - y0) * ICE_SLOW;
    }
  }
}

/** How much of its move a slowed monster keeps. */
export const ICE_SLOW = 0.5;

/** Runs straight away from the player at its own speed (a monster that does not move just cowers). */
function flee(e: Enemy, from: { x: number; y: number }, nav: Nav | null): void {
  const dx = e.x - from.x, dy = e.y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const step = ENEMY[e.kind].speed * DT;
  moveBody(e, (dx / d) * step, (dy / d) * step, radiusOf(e), nav?.obstacles ?? []);
}

function actOne(state: RoomState, e: Enemy, nav: Nav | null): void {
  {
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
    else if (e.kind === 'kingBoss') kingBoss(state, e);
    else if (e.kind === 'escriba') shoot(state, e);
    else if (e.kind === 'traca') chase(state, e, ENEMY.traca.speed, nav);
    else if (e.kind === 'ratKing') ratKing(state, e, nav);
    else if (e.kind === 'crocodilo' || e.kind === 'forjador') smith(state, e, nav);
    else if (e.kind === 'bibliotecario') librarian(state, e, nav);
    else if (e.kind === 'golemLivros') bookGolem(state, e, nav);
    else if (e.kind === 'orc') chase(state, e, e.enraged ? ENEMY.orc.speed * 2 : ENEMY.orc.speed, nav);
    else if (isBoss(e.kind)) boss(state, e);
    if (isBoss(e.kind)) lastStand(state, e);
  }
}

/** A boss's third stage (a quarter of its health left): one burst, then a slow ring. */
export function lastStand(state: RoomState, e: Enemy): void {
  if (!e.lastStand) {
    if (!e.enraged || e.hp > (e.maxHp ?? ENEMY[e.kind].hp) / 4) return;
    e.lastStand = true;
    e.stand = LAST_STAND_EVERY;
    for (let i = 0; i < LAST_STAND_BURST; i++) enemyShot(state, e, (i * 2 * Math.PI) / LAST_STAND_BURST, BOSS_SHOT_SPEED);
    return;
  }
  e.stand = (e.stand ?? LAST_STAND_EVERY) - 1;
  if (e.stand > 0) return;
  e.stand = LAST_STAND_EVERY;
  for (let i = 0; i < LAST_STAND_RING; i++) enemyShot(state, e, (i * 2 * Math.PI) / LAST_STAND_RING, BOSS_SHOT_SPEED);
}

/** Ground enemies that get pushed apart. Shooters stand their ground; bats fly over everything. */
export const PUSHABLE: ReadonlySet<EnemyKind> = new Set<EnemyKind>([
  'chaser', 'charger', 'skeleton', 'tinyZombie', 'orc', 'pumpkin', 'demon', 'ogre', 'bigZombie',
  'slug', 'tinySlug', 'drowned', 'brute', 'mud', 'shaman', 'chort', 'wogol', 'necroBoss', 'queenSlug', 'chortBoss', 'kingBoss', 'traca',
  'ratKing', 'crocodilo', 'forjador', 'bibliotecario', 'golemLivros',
]);
/** How far a pushed enemy may sink into the player: enough to touch (and hurt), never enough to cover them. */
export const CONTACT_DEPTH = 1;

/**
 * Pushes overlapping ground enemies apart so a group never merges into one sprite.
 * When one of the two is a shooter, the other takes the whole push.
 */
export function separate(state: RoomState, nav: Nav | null): void {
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
export function farther(nav: Nav, a: Enemy, b: Enemy): number {
  const steps = (e: Enemy) => nav.field[Math.floor(e.y / TILE) * ROOM_COLS + Math.floor(e.x / TILE)] ?? Infinity;
  const sa = steps(a), sb = steps(b);
  if (sa !== sb) return sa > sb ? 1 : 0;
  return a.id > b.id ? 1 : 0;
}

/**
 * Phase 0 rests; phase 1 winds up, aimed at where the player was when it began;
 * phase 2 dashes along that line until the dash ends or it hits a wall.
 */
export function charge(state: RoomState, e: Enemy, nav: Nav | null): void {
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
export function boss(state: RoomState, e: Enemy): void {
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
export function demon(state: RoomState, e: Enemy): void {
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

/**
 * Rei da Masmorra, the last boss of a rush: everything the Demônio does (rings, fire rain,
 * and enraged the aimed volley and the circle on the player) plus its own aimed fan on a short beat.
 */
export function kingBoss(state: RoomState, e: Enemy): void {
  demon(state, e);
  const enraged = e.enraged === true;
  e.timer3 = (e.timer3 ?? KING_FAN_EVERY) - 1;
  if (e.timer3 > 0) return;
  e.timer3 = enraged ? KING_FAN_EVERY_ENRAGED : KING_FAN_EVERY;
  const shots = enraged ? KING_FAN_SHOTS_ENRAGED : KING_FAN_SHOTS;
  const aim = Math.atan2(state.player.y - e.y, state.player.x - e.x);
  for (let i = 0; i < shots; i++) enemyShot(state, e, aim + (i - (shots - 1) / 2) * SPREAD, ENEMY_SHOT_SPEED * 1.2);
}

/** Points the enemy's unit direction (vx, vy) at the player. */
export function aimAtPlayer(state: RoomState, e: Enemy): void {
  const p = state.player;
  const dx = p.x - e.x, dy = p.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  e.vx = dx / dist;
  e.vy = dy / dist;
}

export function startLeap(e: Enemy): void {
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
export function ogre(state: RoomState, e: Enemy, nav: Nav | null): void {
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

/** Rei Rato: chases the player, throws a ring of shots and raises tiny zombies (never more than RAT_CAP); enraged: both come faster. */
export function ratKing(state: RoomState, e: Enemy, nav: Nav | null): void {
  chase(state, e, ENEMY.ratKing.speed, nav);
  const enraged = e.enraged === true;
  if (--e.timer <= 0) {
    for (let i = 0; i < BOSS_SHOTS; i++) enemyShot(state, e, (i * 2 * Math.PI) / BOSS_SHOTS, BOSS_SHOT_SPEED);
    e.timer = enraged ? RAT_RING_ENRAGED : RAT_RING;
  }
  if (--e.timer2! <= 0) {
    e.timer2 = enraged ? RAT_SUMMON_ENRAGED : RAT_SUMMON;
    if (state.enemies.filter((o) => o.kind === 'tinyZombie').length < RAT_CAP) spawnBeside(state, e, 'tinyZombie');
  }
}

/**
 * Jacaré and Ferreiro: the Ogro's dashes and leaps (timers 1 and 2, `count`) with a second
 * attack on timer 3 while it stands on the ground: the Jacaré fires an aimed fan, the
 * Ferreiro a ring of shots. Enraged, the Ferreiro hammers faster.
 */
export function smith(state: RoomState, e: Enemy, nav: Nav | null): void {
  ogre(state, e, nav);
  if (e.phase === 3 || --e.timer3! > 0) return;
  if (e.kind === 'crocodilo') {
    const aim = Math.atan2(state.player.y - e.y, state.player.x - e.x);
    for (let i = 0; i < CROC_FAN_SHOTS; i++) enemyShot(state, e, aim + (i - (CROC_FAN_SHOTS - 1) / 2) * OGRE_FAN_SPREAD, ENEMY_SHOT_SPEED);
    e.timer3 = CROC_FAN_EVERY;
    return;
  }
  for (let i = 0; i < BOSS_SHOTS; i++) enemyShot(state, e, (i * 2 * Math.PI) / BOSS_SHOTS, BOSS_SHOT_SPEED);
  e.timer3 = e.enraged ? FORGE_RING_ENRAGED : FORGE_RING;
}

/** Bibliotecário: walks slowly at the player throwing a fan of five books every LIBRARIAN_EVERY ticks and calling a scribe (never more than two). */
export function librarian(state: RoomState, e: Enemy, nav: Nav | null): void {
  chase(state, e, ENEMY.bibliotecario.speed, nav);
  const enraged = e.enraged === true;
  if (--e.timer <= 0) {
    const aim = Math.atan2(state.player.y - e.y, state.player.x - e.x);
    const n = enraged ? 7 : 5;
    for (let i = 0; i < n; i++) enemyShot(state, e, aim + (i - (n - 1) / 2) * OGRE_FAN_SPREAD, ENEMY_SHOT_SPEED);
    e.timer = enraged ? LIBRARIAN_EVERY_ENRAGED : LIBRARIAN_EVERY;
  }
  if (--e.timer2! <= 0) {
    e.timer2 = LIBRARIAN_CALL;
    if (state.enemies.filter((o) => o.kind === 'escriba').length < 2) spawnBeside(state, e, 'escriba');
  }
}

/** Golem de Livros: chases the player, drops warned ink puddles under them and sheds bookworms (never more than four). */
export function bookGolem(state: RoomState, e: Enemy, nav: Nav | null): void {
  chase(state, e, ENEMY.golemLivros.speed, nav);
  const enraged = e.enraged === true;
  if (--e.timer <= 0) {
    const p = state.player;
    state.hazards.push({ id: state.nextId++, kind: 'flask', x: p.x, y: p.y, radius: 14, warn: 30, ttl: 1, damage: 1, puddleTtl: enraged ? 300 : 180 });
    e.timer = enraged ? GOLEM_INK_ENRAGED : GOLEM_INK;
  }
  if (--e.timer2! <= 0) {
    e.timer2 = GOLEM_SHED;
    if (state.enemies.filter((o) => o.kind === 'traca').length < 4) spawnBeside(state, e, 'traca');
  }
}

/** Lesma Gosmenta: crawls at the player leaving a hurting trail puddle behind it. */
export function slug(state: RoomState, e: Enemy, nav: Nav | null): void {
  chase(state, e, ENEMY.slug.speed, nav);
  if (--e.timer > 0) return;
  e.timer = SLUG_TRAIL_EVERY;
  state.hazards.push({ id: state.nextId++, kind: 'trail', x: e.x, y: e.y, radius: TRAIL_RADIUS, warn: 0, ttl: TRAIL_TTL, damage: 1 });
}

/**
 * Zumbi Afogado. Phase 0 walks; closer than DROWNED_NEAR it stops and winds up (phase 1,
 * aimed at the player), lunges a short way (phase 2) and rests (phase 3).
 */
export function drowned(state: RoomState, e: Enemy, nav: Nav | null): void {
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
export function brute(state: RoomState, e: Enemy, nav: Nav | null): void {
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
export function mud(state: RoomState, e: Enemy, nav: Nav | null): void {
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
export function freeAt(x: number, y: number, r: number, obstacles: Obstacle[]): boolean {
  return !obstacles.some((o) => x + r > o.x && x - r < o.x + o.w && y + r > o.y && y - r < o.y + o.h);
}

/**
 * Xamã Orc. Phase 0 keeps its distance from the player; every SHAMAN_EVERY ticks it blinks
 * (phase 1, SHAMAN_WARN ticks), teleports to a free spot at least SHAMAN_FAR px from the
 * player and fires a slow shot that homes.
 */
export function shaman(state: RoomState, e: Enemy, nav: Nav | null): void {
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
export function chort(state: RoomState, e: Enemy, nav: Nav | null): void {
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
export function wogol(state: RoomState, e: Enemy, nav: Nav | null): void {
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
export function doc(state: RoomState, e: Enemy): void {
  if (--e.timer > 0) return;
  e.timer = DOC_THROW;
  const p = state.player;
  state.hazards.push({
    id: state.nextId++, kind: 'flask', x: p.x, y: p.y, radius: FLASK_RADIUS, warn: FLASK_WARN, ttl: 1, damage: 1, puddleTtl: TRAIL_TTL,
  });
}

/** A random free spot at least `far` px from the player, or null after a few tries. */
export function randomSpot(state: RoomState, r: number, far: number, nav: Nav | null): { x: number; y: number } | null {
  const p = state.player;
  for (let tries = 0; tries < 12; tries++) {
    const x = TILE + r + rand(state) * (ROOM_W - 2 * (TILE + r));
    const y = TILE + r + rand(state) * (ROOM_H - 2 * (TILE + r));
    if (Math.hypot(x - p.x, y - p.y) >= far && freeAt(x, y, r, nav?.obstacles ?? [])) return { x, y };
  }
  return null;
}

/** Puts one of `kind` next to the boss (on the side of a coin flip), inside the walls. */
export function spawnBeside(state: RoomState, boss: Enemy, kind: EnemyKind): Enemy {
  const r = ENEMY[kind].radius;
  const side = rand(state) < 0.5 ? -1 : 1;
  return spawnEnemy(state, kind, clamp(boss.x + side * (radiusOf(boss) + r + 2), TILE + r, ROOM_W - TILE - r), clamp(boss.y, TILE + r, ROOM_H - TILE - r));
}

/**
 * Necromante Supremo. Phase 0 walks slowly, fires rings of 8 (rotated half a gap every other
 * time) and raises skeletons; phase 1 is the blink before it teleports away from the player,
 * after losing enough health since its last teleport (`count` keeps that health).
 */
export function necroBoss(state: RoomState, e: Enemy, nav: Nav | null): void {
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
  if (state.enemies.filter((o) => o.kind === 'skeleton').length < (enraged ? NECRO_CAP_ENRAGED : NECRO_CAP)) spawnBeside(state, e, 'skeleton').hp = NECRO_SKELETON_HP;
}

/**
 * Rainha Lesma. Phase 0 crawls at the player dripping trail puddles, spits tiny slugs and,
 * every QUEEN_CHARGE ticks, winds up (phase 1) and charges (phase 2), dripping trails along
 * the way. Once, at half health, she floods the room with warned flasks (`vx` marks it).
 * `count` counts the phase ticks of the windup and the charge.
 */
export function queenSlug(state: RoomState, e: Enemy, nav: Nav | null): void {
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
export function chortBoss(state: RoomState, e: Enemy): void {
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

export function startHop(e: Enemy): void {
  e.phase = 1;
  e.air = true;
  e.timer = OGRE_AIR - 1;
}

/** A bullet coming from within the brute's shield cone is stopped. */
export function shielded(e: Enemy, b: Bullet): boolean {
  const speed = Math.hypot(b.vx, b.vy);
  if (speed === 0) return false;
  return (-b.vx / speed) * e.vx + (-b.vy / speed) * e.vy > BRUTE_SHIELD;
}

/** One tick of a dash along (vx, vy); true when a wall or a block cut it short. */
export function dash(e: Enemy, travel: number, nav: Nav | null): boolean {
  const tx = e.x + e.vx * travel, ty = e.y + e.vy * travel;
  moveBody(e, e.vx * travel, e.vy * travel, radiusOf(e), nav?.obstacles);
  return e.x !== tx || e.y !== ty;
}

/** Esqueleto: keeps its distance by moving sideways to the player, fires a 3-shot spread. */
export function skeleton(state: RoomState, e: Enemy, nav: Nav | null): void {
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
export function bigZombie(state: RoomState, e: Enemy): void {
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

/** Stands still and fires one bullet at the player every SHOOTER_DELAY ticks. */
export function shoot(state: RoomState, e: Enemy): void {
  if (--e.timer > 0) return;
  const p = state.player;
  enemyShot(state, e, Math.atan2(p.y - e.y, p.x - e.x), ENEMY_SHOT_SPEED);
  e.timer = SHOOTER_DELAY;
}

export function enemyShot(state: RoomState, e: Enemy, angle: number, speed: number): Bullet {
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
export function hitPlayer(state: RoomState, stats: Stats): void {
  const p = state.player;
  const grazing = stats.grazeHeal > 0 || stats.grazeDmg > 0 || stats.grazeShock > 0;
  state.enemyBullets = state.enemyBullets.filter((b) => {
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d >= b.radius + PLAYER_RADIUS) {
      // A close call: it passes near without touching (counted once per bullet).
      if (grazing && !b.grazed && d < grazeReach(b.radius)) {
        b.grazed = true;
        grazed(state, stats);
      }
      return true;
    }
    hurt(p, b.damage, stats, state);
    return false;
  });
}

/**
 * Walks at the player; stops when touching. Around blocks it follows the room's flow field
 * and slides along them instead of walking through.
 */
export function chase(state: RoomState, e: Enemy, speed = ENEMY[e.kind].speed, nav: Nav | null = null): void {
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
export function flutter(state: RoomState, e: Enemy): void {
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
export function turn(state: RoomState, e: Enemy): void {
  const angle = rand(state) * Math.PI * 2;
  e.vx = Math.cos(angle) * ENEMY[e.kind].speed;
  e.vy = Math.sin(angle) * ENEMY[e.kind].speed;
}
