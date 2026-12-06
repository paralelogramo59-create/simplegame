export interface Input {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
}

import type { Phase } from './phase';
import type { Beam, ShotKind } from './shots';

export interface Stats {
  maxHp: number;
  speed: number;
  damage: number;
  fireDelay: number;
  shotSpeed: number;
  range: number;
  /** Bullets per shot, fanned out. */
  shotCount: number;
  /** 1 = bullets pass through enemies. */
  pierce: number;
  /** Bullet radius in px. */
  shotSize: number;
  /** 1 = shots bounce off a wall once (Ricochete). */
  bounce: number;
  /** 1 = shots turn toward the nearest target (Teleguiado). */
  homing: number;
  /** 1 = a shield blocks one hit and recharges (Escudo). */
  shield: number;
  /** 1 = every few landed hits heal half a heart (Vampiro). */
  vampire: number;
  /** 1 = a landed shot splits into two shards (Estilhaço de Vidro). */
  split: number;
  /** 1 = after being hurt, fires faster for a while (Casca de Cebola). */
  rage: number;
  /** 1 = clearing a room heals half a heart (Chá de Boldo). */
  tea: number;
  /** What a shot is: the newest shot item's kind, or plain bullets. */
  shot: ShotKind;
}

/** The stats that are numbers (items add to them or multiply them; caps clamp them). */
export type NumericStat = Exclude<keyof Stats, 'shot'>;

export type ItemId =
  | 'cafe' | 'bota' | 'luneta' | 'pimenta' | 'coracao'
  | 'estilingue' | 'trevo' | 'agulha' | 'bigorna' | 'lupa'
  | 'ricochete' | 'teleguiado' | 'escudo' | 'vampiro' | 'martelo' | 'arco' | 'pocaoAzul' | 'pocaoVerde'
  | 'laser' | 'raio' | 'bomba' | 'bumerangue' | 'botijao' | 'lencol'
  | 'estilhaco' | 'cebola' | 'boldo' | 'coroa' | 'estrela' | 'relogio';

export interface Player {
  x: number;
  y: number;
  hp: number;
  fireCooldown: number;
  invuln: number;
  /** Escudo: 1 while the shield is up, 0 while it recharges; unset without the item. */
  shield?: number;
  /** Ticks until the shield comes back. */
  shieldTimer?: number;
  /** Landed hits since the last heal (Vampiro). */
  hits?: number;
  /** Hits that landed on this player (never reset; for achievements). */
  taken?: number;
  /** Ticks until Vampiro can heal again. */
  healCooldown?: number;
  /** Botijão: ticks the aim has been held (up to CHARGE_TICKS), and the aim to fire along. */
  charge?: number;
  chargeX?: number;
  chargeY?: number;
  /** Casca de Cebola: ticks left of the faster fire after a hit. */
  rage?: number;
}

export type EnemyKind =
  | 'chaser' | 'bat' | 'shooter' | 'charger' | 'skeleton' | 'tinyZombie' | 'orc' | 'pumpkin'
  | 'demon' | 'ogre' | 'bigZombie'
  | 'slug' | 'tinySlug' | 'drowned' | 'brute'
  | 'mud' | 'shaman' | 'chort' | 'wogol' | 'doc'
  | 'necroBoss' | 'queenSlug' | 'chortBoss' | 'kingBoss'
  | 'escriba' | 'traca' | 'ratKing' | 'crocodilo' | 'forjador' | 'bibliotecario' | 'golemLivros';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  /** Behaviour state; meaning depends on kind. */
  vx: number;
  vy: number;
  timer: number;
  phase: number;
  /** Second phase: set once when health first drops to half (bosses, the masked orc). */
  enraged?: boolean;
  /** Third stage: set once when a boss's health first drops to a quarter; it then rings the room with shots on top of its own attacks. */
  lastStand?: boolean;
  /** Ticks until the next last-stand ring. */
  stand?: number;
  /** Brute: the tick its shield last stopped a shot (for a clang). */
  blockedAt?: number;
  /** Health it spawned with when a phase scaled it (else the kind's base): the second phase starts at half of this. */
  maxHp?: number;
  /** Off the ground: bullets pass through it and touching it does not hurt. */
  air?: boolean;
  /** A second behaviour timer: a boss's signature attack. */
  timer2?: number;
  /** Repeats left of the current attack (the ogre's dashes or leaps). */
  count?: number;
  /** A third behaviour timer (the big zombie's Gosma Tóxica). */
  timer3?: number;
  /** Rainha Lesma: she has already flooded the room (once, at half health). */
  flooded?: boolean;
}

/**
 * A telegraphed area attack: harmless for `warn` ticks (drawn as a warning), then active
 * for `ttl` ticks, hurting a player inside its radius.
 */
export interface Hazard {
  id: number;
  kind: 'fire' | 'slam' | 'spit' | 'puddle' | 'trail' | 'flask';
  x: number;
  y: number;
  radius: number;
  warn: number;
  ttl: number;
  damage: number;
  /** For a spit: how long the puddle it leaves on landing lasts. */
  puddleTtl?: number;
}

export interface Bullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl: number;
  radius: number;
  damage: number;
  pierce: number;
  /** Enemy ids (floor) or player ids (duel slippers) this bullet already hit. */
  hits: (number | string)[];
  /** Wall bounces left (Ricochete). */
  bounces?: number;
  /** Turn rate toward the nearest target, rad/s (Teleguiado). */
  homing?: number;
  /** Drawn as something other than a plain shot: a dart from a dart trap. */
  look?: 'dart';
  /** A shot item's bullet: a firecracker, a slipper or a ghost shot. */
  kind?: 'bomba' | 'bumerangue' | 'lencol';
  /** A slipper on its way back. */
  back?: boolean;
  /** A shard of a split shot: it does not split again. */
  shard?: boolean;
}

/** A solid block in a duel arena, in world px (tile-aligned). */
export interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Dir = 'up' | 'down' | 'left' | 'right';

/** What stands on a floor tile: rocks, crates and pits stop walking; rocks and crates stop shots; debris is a broken crate. */
export type BlockKind = 'rock' | 'crate' | 'debris' | 'pit' | 'spikes' | 'turret' | 'button' | 'chest' | 'crack';

/** One obstacle tile in a floor room, in room tile coordinates (the walls are col 0 and 14, row 0 and 8). */
export interface Block {
  col: number;
  row: number;
  kind: BlockKind;
  /** Crates and cracked blocks: damage left before it breaks into debris. */
  hp?: number;
  /** Rhythmic spikes (challenge rooms): which half of the beat they are up in. Unset: always up. */
  phase?: 0 | 1;
  /** Dart traps: which way they shoot. */
  dir?: Dir;
}

/** What an enemy slot in a room layout asks for; the floor fills it with a kind of that role. */
export type Role = 'walker' | 'shooter' | 'flyer' | 'heavy' | 'swarm';
export type RoomKind = 'start' | 'normal' | 'item' | 'boss' | 'challenge' | 'rush' | 'shop' | 'secret' | 'sacrifice';

export interface RoomSpec {
  id: number;
  /** Position on the floor grid. */
  gx: number;
  gy: number;
  kind: RoomKind;
  /** Doors from the start room. */
  depth: number;
  /** Neighbour room id through each door. */
  doors: Partial<Record<Dir, number>>;
  spawns: { kind: EnemyKind; x: number; y: number }[];
  /** The room's obstacles, from its layout. */
  blocks: Block[];
  /** A boss rush room: the phase it looks like (floors use their own phase). */
  phase?: Phase;
}

export interface FloorLayout {
  seed: number;
  rooms: RoomSpec[];
  startId: number;
  bossId: number;
  itemRoomId: number;
  /** The optional challenge room: a dead end added to the 9-room tree (always the last room). */
  challengeId: number;
  /** The optional extra dead-end rooms (unset when this floor has none): a shop, a secret room behind a cracked block, a sacrifice room. */
  shopId?: number;
  secretId?: number;
  sacrificeId?: number;
  /** The phase this floor is drawn for (monsters, bosses). */
  phase: Phase;
  /** A boss rush: the six bosses one after the other (see rush.ts). */
  rush?: boolean;
  /** A boss rush's difficulty (see RUSH_LEVELS); unset is Normal. */
  level?: 0 | 1 | 2;
  /** Seeded item order: [0] and [1] are the item room's choice, [2] is dropped by the boss. */
  items: ItemId[];
}

export interface Pickup {
  id: number;
  kind: 'item' | 'heart' | 'exit' | 'coin';
  x: number;
  y: number;
  item?: ItemId;
  /** Pickups with the same choice are alternatives: taking one removes the others. */
  choice?: number;
  /** A shop or sacrifice price: coins, or health (`pay: 'hp'`) that must stay above 0 after paying. */
  price?: number;
  pay?: 'coin' | 'hp';
  /** Room tick from which it can be taken (a reward needs a moment to show). */
  until?: number;
}

export interface RoomState {
  tick: number;
  player: Player;
  enemies: Enemy[];
  /** Player bullets. */
  bullets: Bullet[];
  enemyBullets: Bullet[];
  /** Telegraphed area attacks; emptied when the room is cleared. */
  hazards: Hazard[];
  pickups: Pickup[];
  /** Lasers, bolts, gas beams and blasts on screen (see Beam). */
  beams: Beam[];
  /** Obstacle tiles; empty in rooms without a layout (and in duels). */
  blocks: Block[];
  nextId: number;
  cleared: boolean;
  /** Ticks left during which enemies neither move nor attack. */
  grace: number;
  /** Seeded random state for in-room behaviour; advance with rand(). */
  rng: number;
  /** A solved challenge room: its spikes lie flat and its dart traps are silent. */
  trapsOff?: boolean;
}
