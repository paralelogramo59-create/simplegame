import type { Dir, EnemyKind, Stats } from './types';

export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;

export const TILE = 16;
export const ROOM_COLS = 15;
export const ROOM_ROWS = 9;
export const ROOM_W = ROOM_COLS * TILE;
export const ROOM_H = ROOM_ROWS * TILE;

export const PLAYER_RADIUS = 5;
export const BULLET_RADIUS = 2;
/** Radians between bullets of one multi-shot. */
export const SPREAD = 0.2;
export const ENEMY_RADIUS = 6;

export const CHASER_SPEED = 35;
export const CHASER_HP = 3;
export const ENEMY_COUNT = 4;
export const CONTACT_DAMAGE = 1;
export const INVULN_TICKS = 30;
export const SPAWN_MIN_DISTANCE = 48;

/** Per-kind hit points, body radius (px) and speed (px/s). */
export const ENEMY: Record<EnemyKind, { hp: number; radius: number; speed: number }> = {
  chaser: { hp: 3, radius: 6, speed: 35 },
  bat: { hp: 2, radius: 5, speed: 55 },
  shooter: { hp: 4, radius: 6, speed: 0 },
  charger: { hp: 5, radius: 6, speed: 150 },
  skeleton: { hp: 4, radius: 6, speed: 30 },
  tinyZombie: { hp: 1, radius: 4, speed: 60 },
  orc: { hp: 6, radius: 7, speed: 25 },
  pumpkin: { hp: 3, radius: 6, speed: 30 },
  slug: { hp: 5, radius: 7, speed: 18 },
  tinySlug: { hp: 1, radius: 4, speed: 55 },
  drowned: { hp: 6, radius: 6, speed: 28 },
  brute: { hp: 12, radius: 7, speed: 22 },
  mud: { hp: 4, radius: 6, speed: 40 },
  shaman: { hp: 5, radius: 6, speed: 30 },
  chort: { hp: 4, radius: 6, speed: 0 },
  wogol: { hp: 8, radius: 7, speed: 0 },
  doc: { hp: 5, radius: 6, speed: 0 },
  necroBoss: { hp: 60, radius: 12, speed: 14 },
  queenSlug: { hp: 65, radius: 12, speed: 14 },
  chortBoss: { hp: 60, radius: 12, speed: 0 },
  kingBoss: { hp: 100, radius: 13, speed: 22 },
  escriba: { hp: 5, radius: 6, speed: 30 },
  traca: { hp: 2, radius: 4, speed: 50 },
  ratKing: { hp: 58, radius: 12, speed: 24 },
  crocodilo: { hp: 60, radius: 12, speed: 0 },
  forjador: { hp: 62, radius: 12, speed: 20 },
  bibliotecario: { hp: 60, radius: 12, speed: 14 },
  golemLivros: { hp: 66, radius: 12, speed: 14 },
  demon: { hp: 50, radius: 12, speed: 24 },
  ogre: { hp: 55, radius: 12, speed: 20 },
  bigZombie: { hp: 60, radius: 12, speed: 14 },
};

/** One of these guards each floor's last room. */
export const BOSS_KINDS: readonly EnemyKind[] = ['demon', 'ogre', 'bigZombie', 'necroBoss', 'queenSlug', 'chortBoss', 'kingBoss',
  'ratKing', 'crocodilo', 'forjador', 'bibliotecario', 'golemLivros'];
export const isBoss = (kind: EnemyKind): boolean => BOSS_KINDS.includes(kind);

export const BAT_TURN_TICKS = 30;
export const SHOOTER_DELAY = 60;
export const ENEMY_SHOT_SPEED = 70;
export const ENEMY_SHOT_RANGE = 180;
export const ENEMY_SHOT_RADIUS = 3;
export const CHARGER_REST = 40;
export const CHARGER_WINDUP = 18;
export const CHARGER_DASH = 14;
export const BOSS_BURST = 75;
export const BOSS_SHOTS = 8;
export const BOSS_SHOT_SPEED = 60;

/** Demônio: ring of BOSS_SHOTS every DEMON_RING_EVERY ticks; Chuva de Fogo every DEMON_RAIN_EVERY. */
export const DEMON_RING_EVERY = 60;
export const DEMON_RAIN_EVERY = 150;
/** Fire circles: warning ticks, radius, damage, how far from the player they land, how many. */
export const FIRE_WARN = 30;
export const FIRE_RADIUS = 12;
export const FIRE_DAMAGE = 2;
export const FIRE_SPREAD = 40;
export const FIRE_COUNT = 4;
export const FIRE_COUNT_ENRAGED = 6;

/** Ogro: rest, then three dashes, then a fan of shots; Salto Esmagador every OGRE_LEAP_EVERY ticks. */
export const OGRE_REST = 40;
export const OGRE_DASHES = 3;
export const OGRE_DASH_SPEED = 140;
export const OGRE_DASH_TICKS = 12;
export const OGRE_FAN = 5;
export const OGRE_FAN_ENRAGED = 7;
export const OGRE_FAN_SPREAD = 0.25;
export const OGRE_LEAP_EVERY = 180;
/**
 * Ticks in the air (the takeoff tick counts). Its shadow chases the player at OGRE_AIR_SPEED,
 * slower than any build walks, and stops for the last OGRE_AIR_LOCK ticks: a player who
 * moves away always gets out from under it.
 */
export const OGRE_AIR = 30;
export const OGRE_AIR_SPEED = 45;
export const OGRE_AIR_LOCK = 10;
export const SLAM_RADIUS = 16;
export const SLAM_DAMAGE = 2;
export const SLAM_SHOTS = 10;

/** Esqueleto: 3-shot spread every SKELETON_FIRE ticks; switches sides every SKELETON_TURN. */
export const SKELETON_FIRE = 60;
export const SKELETON_TURN = 45;
export const SPREAD_WIDE = 0.25;
/** Abóbora: shots in the ring it bursts into. */
export const PUMPKIN_SHOTS = 6;
/** Zumbi Gigante: aimed shots, summons (cap alive), Gosma Tóxica. */
export const BIG_ZOMBIE_FIRE = 75;
export const BIG_ZOMBIE_SUMMON = 150;
export const BIG_ZOMBIE_SUMMON_ENRAGED = 90;
export const BIG_ZOMBIE_MAX_TINY = 4;
export const BIG_ZOMBIE_GOO = 200;
export const SPIT_WARN = 20;
export const SPIT_SPREAD = 30;
export const PUDDLE_RADIUS = 12;
export const PUDDLE_TTL = 180;
export const PUDDLE_TTL_ENRAGED = 270;

/** Lesma Gosmenta: a hurting trail puddle (TRAIL_RADIUS px, TRAIL_TTL ticks) every SLUG_TRAIL_EVERY ticks. */
export const SLUG_TRAIL_EVERY = 20;
export const TRAIL_RADIUS = 6;
export const TRAIL_TTL = 150;
/** Zumbi Afogado: closer than DROWNED_NEAR it winds up, lunges (px/s, ticks), rests. */
export const DROWNED_NEAR = 44;
export const DROWNED_WINDUP = 20;
export const DROWNED_LUNGE_SPEED = 150;
export const DROWNED_LUNGE_TICKS = 6;
export const DROWNED_REST = 40;
/** Orc Brutamontes: turns toward the player at BRUTE_TURN rad/s; its shield stops bullets coming from within 70 degrees of its facing. */
export const BRUTE_TURN = 1.2;
/**
 * Necromante Supremo: a ring of 8 every NECRO_RING_EVERY ticks, a skeleton every NECRO_SUMMON
 * (never more than NECRO_CAP alive), and when it has lost NECRO_TELE_DAMAGE health since the
 * last time it blinks NECRO_WARN ticks and teleports. Enraged: faster, a bigger cap, blinks sooner.
 */
export const NECRO_RING_EVERY = 75;
export const NECRO_RING_ENRAGED = 50;
export const NECRO_SUMMON = 180;
export const NECRO_SUMMON_ENRAGED = 120;
export const NECRO_CAP = 3;
/** Rei da Masmorra (the last boss of a rush): an aimed fan of KING_FAN_SHOTS every KING_FAN_EVERY ticks, on top of the Demônio's rings and fire rain. */
export const KING_FAN_EVERY = 70;
export const KING_FAN_EVERY_ENRAGED = 45;
export const KING_FAN_SHOTS = 5;
export const KING_FAN_SHOTS_ENRAGED = 7;
/** Rei Rato: a ring every RAT_RING ticks and tiny zombies raised every RAT_SUMMON (never more than RAT_CAP). Jacaré: an aimed fan of CROC_FAN_SHOTS every CROC_FAN_EVERY on top of its dashes. Ferreiro: a ring every FORGE_RING on top of the Ogro's leaps. */
export const RAT_RING = 80;
export const RAT_RING_ENRAGED = 55;
export const RAT_SUMMON = 200;
export const RAT_SUMMON_ENRAGED = 130;
export const RAT_CAP = 3;
export const CROC_FAN_EVERY = 90;
export const CROC_FAN_SHOTS = 3;
export const FORGE_RING = 140;
export const FORGE_RING_ENRAGED = 90;
export const LIBRARIAN_EVERY = 80;
export const LIBRARIAN_EVERY_ENRAGED = 55;
export const LIBRARIAN_CALL = 260;
export const GOLEM_INK = 70;
export const GOLEM_INK_ENRAGED = 45;
export const GOLEM_SHED = 170;
/** Third stage of every boss: a burst of LAST_STAND_BURST shots as it begins, then a ring of LAST_STAND_RING every LAST_STAND_EVERY ticks. */
export const LAST_STAND_BURST = 12;
export const LAST_STAND_RING = 8;
export const LAST_STAND_EVERY = 110;
/** The skeletons a necromancer raises have one hit point: the boss raises them often. */
export const NECRO_SKELETON_HP = 1;
/** Boss rush: the health of the boss in room 1, 2, ... 7, whatever the kind (the shuffle must never make a boss weaker than the one before). */
/** Coins: the chance a cleared room drops one (and a second); shop prices; the sacrifice room's price: max health lost (one heart container). */
export const COIN_CHANCE = 0.7;
export const COIN_EXTRA_CHANCE = 0.25;
export const SHOP_ITEM_PRICE = 3;
export const SHOP_HEART_PRICE = 2;
export const SACRIFICE_HP = 2;

/** Boss rush difficulty: 0 Normal, 1 Difícil, 2 Pesadelo: boss health multiplier and starting health (hp, 2 per heart). */
export type RushLevel = 0 | 1 | 2;
export const RUSH_LEVELS: readonly { name: string; bossHp: number; hp: number }[] = [
  { name: 'Normal', bossHp: 1, hp: 6 },
  { name: 'Difícil', bossHp: 1.35, hp: 4 },
  { name: 'Pesadelo', bossHp: 1.75, hp: 2 },
];
export const RUSH_BOSS_HP: readonly number[] = [55, 62, 68, 75, 81, 88, 160];
export const NECRO_CAP_ENRAGED = 4;
export const NECRO_TELE_DAMAGE = 12;
export const NECRO_TELE_ENRAGED = 8;
export const NECRO_WARN = 20;
/**
 * Rainha Lesma: a trail puddle every QUEEN_TRAIL ticks; every QUEEN_CHARGE ticks a charge
 * (QUEEN_WINDUP warning, then QUEEN_DASH ticks at QUEEN_DASH_SPEED px/s, dripping trails);
 * a tiny slug every QUEEN_SPIT ticks (cap QUEEN_TINY_CAP); at half health QUEEN_FLOOD warned flasks.
 */
export const QUEEN_TRAIL = 15;
export const QUEEN_CHARGE = 170;
export const QUEEN_WINDUP = 24;
export const QUEEN_DASH = 12;
export const QUEEN_DASH_SPEED = 150;
export const QUEEN_SPIT = 130;
export const QUEEN_SPIT_ENRAGED = 90;
export const QUEEN_TINY_CAP = 4;
export const QUEEN_TINY_CAP_ENRAGED = 6;
export const QUEEN_FLOOD = 5;
/** Capetão: rests CHORTB_REST, hops (OGRE_AIR ticks; a telegraphed fire ring of 6 around where it lands), every third attack a fire breath (CHORTB_WINDUP warning). */
export const CHORTB_REST = 60;
export const CHORTB_WINDUP = 30;
export const CHORTB_RING = 30;
/** Monte de Lama: under the floor (untouchable) for MUD_SUBMERGED ticks, up for MUD_UP, a ring of MUD_SHOTS when it pops up. */
export const MUD_SUBMERGED = 60;
export const MUD_UP = 40;
export const MUD_SHOTS = 4;
/** A creeping mud heap stops this far (px) from the player, so it never surfaces in contact. */
export const MUD_KEEP = 30;
/** Xamã Orc: every SHAMAN_EVERY ticks it blinks for SHAMAN_WARN, teleports at least SHAMAN_FAR px from the player and fires a slow shot that homes. */
export const SHAMAN_EVERY = 90;
export const SHAMAN_WARN = 20;
export const SHAMAN_FAR = 60;
export const SHAMAN_SHOT_SPEED = 45;
export const SHAMAN_HOMING = 1.2;
/** Capetinha: rests CHORT_REST ticks, hops for CHORT_HOP to CHORT_LAND px from the player, fires two shots CHORT_SHOT_GAP ticks apart. */
export const CHORT_REST = 50;
export const CHORT_HOP = 18;
export const CHORT_LAND = 28;
export const CHORT_SHOT_GAP = 6;
/** Bicho-Papão: waits for the player to share its row or column (within WOGOL_LANE px), winds up, rushes up to WOGOL_RUSH ticks, rests. */
export const WOGOL_LANE = 8;
export const WOGOL_WINDUP = 14;
export const WOGOL_SPEED = 170;
export const WOGOL_RUSH = 40;
export const WOGOL_REST = 50;
/** Doutor da Peste: a flask every DOC_THROW ticks, FLASK_WARN ticks of warning, FLASK_RADIUS px, leaving a burning puddle. */
export const DOC_THROW = 100;
export const FLASK_WARN = 25;
export const FLASK_RADIUS = 12;
export const BRUTE_SHIELD = Math.cos((70 * Math.PI) / 180);

/** speed and shotSpeed in px/s, fireDelay in ticks, range in px. */
export const DEFAULT_STATS: Stats = {
  maxHp: 6,
  speed: 70,
  damage: 1,
  fireDelay: 10,
  shotSpeed: 140,
  range: 130,
  shotCount: 1,
  pierce: 0,
  shotSize: 2,
  bounce: 0,
  homing: 0,
  shield: 0,
  vampire: 0,
  split: 0,
  rage: 0,
  tea: 0,
  back: 0, side: 0, spread: SPREAD, echo: 0, pop: 0, wobble: 0, crit: 0,
  knock: 0, orbit: 0, chain: 0,
  fire: 0, poison: 0, ice: 0, shock: 0, wet: 0, oil: 0, fear: 0, mark: 0,
  armor: 0, dodge: 0, iframes: 0,
  thorns: 0, revive: 0, nova: 0, eraser: 0, panic: 0, whistle: 0, slowBullets: 0,
  lowHp: 0, fullHp: 0, still: 0, streak: 0,
  killHeal: 0, killBoom: 0, contagion: 0, clearShield: 0, growth: 0,
  coinDmg: 0, magnet: 0, luck: 0, discount: 0, reveal: 0, killCoin: 0,
  grazeHeal: 0, grazeDmg: 0, grazeShock: 0,
  rainbow: 0, chaosShot: 0,
  shot: 'bullet',
  syn: [],
};

/** Estilhaço de Vidro: a landed shot splits into two shards this far off its line, living SHARD_TTL ticks with this share of the damage. */
export const SHARD_ANGLE = (50 * Math.PI) / 180;
export const SHARD_TTL = 10;
export const SHARD_DAMAGE = 0.5;
/** Casca de Cebola: fire this much faster (ticks of delay) for RAGE_TICKS after being hurt. */
export const RAGE_FIRE = 3;
export const RAGE_TICKS = 150;

/** Teleguiado: turn rate (rad/s) and how far a shot looks for a target. */
export const HOMING_TURN = 2.5;
export const HOMING_RANGE = 80;
/** A dodged hit leaves DODGE_GRACE ticks of grace; a revive brings the player back with REVIVE_HP and this many ticks of grace. */
export const DODGE_GRACE = 12;
export const REVIVE_HP = 2;
export const REVIVE_INVULN = 90;
/** Escudo: ticks without being hit before the shield comes back. */
export const SHIELD_RECHARGE = 240;
/** Vampiro: landed hits per half heart healed, and at most one heal per VAMPIRE_COOLDOWN ticks. */
export const VAMPIRE_HITS = 3;
export const VAMPIRE_COOLDOWN = 90;

/** Damage a crate takes from the player's shots before it breaks. */
export const CRATE_HP = 3;
/** Standing on spikes hurts this much (half a heart), through the normal invulnerability. */
export const SPIKE_DAMAGE = 1;

/** Rhythmic spikes: a beat of SPIKE_PERIOD ticks, up for the last SPIKE_UP, rising (a warning) for SPIKE_WARN before. */
export const SPIKE_PERIOD = 60;
export const SPIKE_UP = 30;
export const SPIKE_WARN = 10;
/** Dart traps: one dart every TURRET_PERIOD ticks, telegraphed for TURRET_WARN ticks; px/s and px. */
export const TURRET_PERIOD = 54;
export const TURRET_WARN = 12;
export const DART_SPEED = 100;
export const DART_RANGE = 200;

export const FLOOR_GRID = 7;
export const FLOOR_ROOMS = 9;

/** Bumped whenever client and server must change together; a mismatched client is refused. */
export const PROTOCOL_VERSION = 11;
/** Error code a room answers a client of another version with. */
export const VERSION_MISMATCH = 4100;

/** The wall tile each door occupies. */
export const DOOR_TILE: Record<Dir, { col: number; row: number }> = {
  up: { col: 7, row: 0 },
  down: { col: 7, row: 8 },
  left: { col: 0, row: 4 },
  right: { col: 14, row: 4 },
};

/** The floor tile just inside each door: a layout keeps it plain floor. */
export const DOOR_FRONT: Record<Dir, { col: number; row: number }> = {
  up: { col: 7, row: 1 },
  down: { col: 7, row: 7 },
  left: { col: 1, row: 4 },
  right: { col: 13, row: 4 },
};

/** Where a player stands just inside each door; also where they appear when entering through it. */
export const DOOR_POINT: Record<Dir, { x: number; y: number }> = {
  up: { x: 120, y: 24 },
  down: { x: 120, y: 120 },
  left: { x: 24, y: 72 },
  right: { x: 216, y: 72 },
};
