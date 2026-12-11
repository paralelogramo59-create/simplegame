import type { ITEM_DATA } from './itemData';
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
  /** Shot shape: bullets also fired backwards and to both sides (0 or 1). */
  back: number;
  side: number;
  /** Radians between the bullets of one multi-shot. */
  spread: number;
  /** 1 = every shot repeats once a moment later. */
  echo: number;
  /** 1 = a bullet that reaches the end of its range bursts into four small ones. */
  pop: number;
  /** 1 = bullets weave side to side. */
  wobble: number;
  /** Chance (0 to 1) a shot hits for double damage. */
  crit: number;
  /** Impact: how hard a hit shoves a monster (floor only); circling bodies that guard you and hurt monsters; extra jumps of a bolt or arc. */
  knock: number;
  orbit: number;
  chain: number;
  /** Elements every hit carries (0 = none; more = lasts longer): burn, stacking poison, slow then freeze, arcing shock, wet, oil (fuel), fear (floor only), mark (takes more damage). */
  fire: number;
  poison: number;
  ice: number;
  shock: number;
  wet: number;
  oil: number;
  fear: number;
  mark: number;
  /** Defence: blue half hearts that soak hits first; chance to ignore a hit; extra ticks of invulnerability after a hit. */
  armor: number;
  dodge: number;
  iframes: number;
  /** Hurt triggers: touching monsters take damage; come back once from the dead; a ring of shots; wipe enemy bullets; a burst of speed (floor only); freeze monsters (floor only); enemy bullets near you slow down. */
  thorns: number;
  revive: number;
  nova: number;
  eraser: number;
  panic: number;
  whistle: number;
  slowBullets: number;
  /** Conditional damage: at one heart; at full health; after standing still; while killing in a chain. */
  lowHp: number;
  fullHp: number;
  still: number;
  streak: number;
  /** Kills: heal now and then; explode; spread burn and poison to neighbours. Clears: a blue half heart per cleared room; damage grows per cleared room until hurt. */
  killHeal: number;
  killBoom: number;
  contagion: number;
  clearShield: number;
  growth: number;
  /** Coins (floor only): damage from coins held, pickup reach, luck with drops, shop discount, whole minimap, coins from kills. */
  coinDmg: number;
  magnet: number;
  luck: number;
  discount: number;
  reveal: number;
  killCoin: number;
  /** Graze: a monster bullet that passes close without hitting heals now and then, boosts damage, or arcs a shock. */
  grazeHeal: number;
  grazeDmg: number;
  grazeShock: number;
  /** Shots cycle through fire, ice, poison and shock; every shot gets a random trick. */
  rainbow: number;
  chaosShot: number;
  /** What a shot is: the newest shot item's kind, or plain bullets. */
  shot: ShotKind;
  /** Ids of the named synergies active in this build (see synergy.ts); the simulation reads them. */
  syn: string[];
}

/** The stats that are numbers (items add to them or multiply them; caps clamp them). */
export type NumericStat = Exclude<keyof Stats, 'shot' | 'syn'>;

/** Statuses on a body, each as ticks left (poison also counts its stacks). */
export interface Fx {
  burn?: number;
  poison?: number;
  poisonN?: number;
  /** Ticks until the next burn / poison damage: they keep their own beat, however often the status is renewed. */
  burnT?: number;
  poisonT?: number;
  ice?: number;
  iceHits?: number;
  shock?: number;
  wet?: number;
  oil?: number;
  mark?: number;
  fear?: number;
  frozen?: number;
  /** Ticks until another reaction may fire on this body. */
  react?: number;
  /** Ticks until a circling body may hurt this one again. */
  orb?: number;
  /** Ticks after a freeze ended during which the body cannot be frozen again. */
  thaw?: number;
}

/** Every item id, taken from the catalogue (itemData.ts). */
export type ItemId = keyof typeof ITEM_DATA;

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
  /** Blue half hearts: they take hits before health does. */
  armor?: number;
  /** Set when a hit lands (1) or brings the player back from the dead (2); the simulation answers it (nova, eraser, ...) at the end of the tick, then clears it. */
  hurtFlag?: number;
  /** Burn and poison damage not yet worth a whole half heart (duel fighters). */
  dot?: number;
  /** The one come-back from the dead has been used. */
  revived?: boolean;
  /** Ticks left of a burst of speed after a hit (floor only). */
  panic?: number;
  /** Ticks stood still; length of the current kill chain and ticks left to extend it. */
  still?: number;
  streak?: number;
  streakT?: number;
  /** Kills since the last Bolo; rooms cleared since last hurt (damage that grows). */
  kills?: number;
  growth?: number;
  /** Close calls with monster bullets, and ticks left of the damage they gave. */
  graze?: number;
  grazeBoost?: number;
  /** Coins held, mirrored from the floor for the coin damage bonus. */
  coins?: number;
  /** Shots fired, to cycle the rainbow. */
  shots?: number;
  /** Eco: the repeat of a shot, due in `t` ticks along this aim. */
  echo?: { t: number; ax: number; ay: number };
  /** Statuses on a duel fighter (burn, poison, ice, wet, oil, shock, mark). */
  fx?: Fx;
  /** Ticks left before a Biblioteca teleport rune may warp the player again. */
  warpCd?: number;
}

/** Champion traits carried by occasional elite monsters in deeper rooms. */
export type EliteKind = 'fire' | 'ice' | 'shock' | 'swift';

export type EnemyKind =
  | 'chaser' | 'bat' | 'shooter' | 'charger' | 'skeleton' | 'tinyZombie' | 'orc' | 'pumpkin'
  | 'demon' | 'ogre' | 'bigZombie'
  | 'slug' | 'tinySlug' | 'drowned' | 'brute'
  | 'mud' | 'shaman' | 'chort' | 'wogol' | 'doc'
  | 'necroBoss' | 'queenSlug' | 'chortBoss' | 'kingBoss'
  | 'escriba' | 'traca' | 'ratKing' | 'crocodilo' | 'forjador' | 'bibliotecario' | 'golemLivros';

/** Where a scripted boss is in its routine: the attack it is on, ticks into it, rest left, the stage it knows it is in, whether a roar is due when its pause ends, and a scratch angle for the attack. */
export interface BossState {
  i: number;
  t: number;
  rest: number;
  stage: 1 | 2 | 3;
  roar: boolean;
  a: number;
}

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
  /** Third stage: set once when a boss's health first drops to a quarter; it then fights with its third-stage attacks. */
  lastStand?: boolean;
  /** A boss gathering itself for a new stage: ticks left in which nothing hurts it (see damageEnemy). */
  hold?: number;
  /** Brute: the tick its shield last stopped a shot (for a clang). */
  blockedAt?: number;
  /** Health it spawned with when a phase scaled it (else the kind's base): the second phase starts at half of this. */
  maxHp?: number;
  /** Off the ground: bullets pass through it and touching it does not hurt. */
  air?: boolean;
  /** A second behaviour timer (the skeleton's side switch). */
  timer2?: number;
  /** A boss winding up an attack: ticks left of the warning (the sprite flashes). */
  tele?: number;
  /** A scripted boss's place in its attack list (see bossScript.ts). */
  bs?: BossState;
  /** Burn, poison, ice and the like (see Fx). */
  fx?: Fx;
  /** Knockback: px per tick it is still sliding, fading each tick. */
  kx?: number;
  ky?: number;
  /** Ticks left until spikes, flame vents or burning pools may hurt this monster again. */
  spikeCd?: number;
  /** Champion variant: tougher, tinted, carries a signature trait and guarantees a drop. */
  elite?: EliteKind;
  /** Ticks until an elite's periodic trait fires again. */
  eliteCd?: number;
}

/**
 * A telegraphed area attack: harmless for `warn` ticks (drawn as a warning), then active
 * for `ttl` ticks, hurting a player inside its radius. `burnPool` (ignited oil) hurts monsters too.
 */
export interface Hazard {
  id: number;
  kind: 'fire' | 'slam' | 'spit' | 'puddle' | 'trail' | 'flask' | 'burnPool';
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
  /** Drawn as something other than a plain purple shot: a dart from a dart trap, or a boss's own colour. */
  look?: BulletLook;
  /** A monster bullet that bursts into `shards` bullets where its fuse ends (`arc` rad around its heading; all around if unset). */
  fuse?: { shards: number; speed: number; arc?: number };
  /** A monster bullet that hangs in place for `t` more ticks, then flies at the player at `speed`. */
  hold?: { t: number; speed: number };
  /** A shot item's bullet: a firecracker, a slipper or a ghost shot. */
  kind?: 'bomba' | 'bumerangue' | 'lencol' | 'foguete' | 'onda';
  /** A slipper on its way back. */
  back?: boolean;
  /** A shard of a split shot: it does not split again. */
  shard?: boolean;
  /** Turns at this many rad/s, flipping direction every `flip` ticks (a weaving shot); `age` counts the ticks it has flown. */
  curve?: number;
  flip?: number;
  age?: number;
  /** Speeds up by `accel` px/s each second until `vmax` px/s (a rocket). */
  accel?: number;
  vmax?: number;
  /** Bursts into four small shots where it ends (Pipoca). */
  pop?: boolean;
  /** Carries this element whatever the build's own (rainbow, chaos). */
  el?: 'fire' | 'poison' | 'ice' | 'shock';
  /** A critical shot: it already does double damage. */
  crit?: boolean;
  /** A monster bullet that has been inside the close-call ring; it counts as a close call when it leaves the ring without touching. */
  near?: boolean;
  /** A monster bullet already counted as a close call. */
  grazed?: boolean;
  /** A bullet born inside a wall: it comes out of it without dying there. */
  emerge?: boolean;
  /** A monster bullet already slowed by Câmera Lenta. */
  slowed?: boolean;
}

/** How a monster bullet is drawn: a dart trap's dart, or the colour of the boss that fired it. */
export type BulletLook = 'dart' | 'ember' | 'slime' | 'bone' | 'ink' | 'gold' | 'ice';

/** A solid block in a duel arena, in world px (tile-aligned). */
export interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Dir = 'up' | 'down' | 'left' | 'right';

/**
 * What stands on a floor tile: rocks, crates, pits, dart traps, chests, barrels and totems stop walking;
 * all of those except pits stop shots; water, oil, web, vent, rune, spikes, button and debris are walked over.
 */
export type BlockKind =
  | 'rock' | 'crate' | 'debris' | 'pit' | 'spikes' | 'turret' | 'button' | 'chest'
  | 'barrel' | 'water' | 'oil' | 'web' | 'vent' | 'rune' | 'totem';

/** One obstacle tile in a floor room, in room tile coordinates (the walls are col 0 and 14, row 0 and 8). */
export interface Block {
  col: number;
  row: number;
  kind: BlockKind;
  /** Breakable props (crates, barrels, totems): damage left before they break into debris. */
  hp?: number;
  /** Rhythmic spikes and flame vents: which half of the beat they are up in. Unset: always up. */
  phase?: 0 | 1;
  /** Dart traps: which way they shoot. */
  dir?: Dir;
  /** Tinted/cracked rock: hides coins and a blue armor heart when broken by a blast or charger. */
  cracked?: boolean;
  /** Spent debris left by a burned cobweb or ignited oil slick (drawn as faint soot instead of wood). */
  spent?: boolean;
}

/** What an enemy slot in a room layout asks for; the floor fills it with a kind of that role. */
export type Role = 'walker' | 'shooter' | 'flyer' | 'heavy' | 'swarm';
export type RoomKind = 'start' | 'normal' | 'item' | 'boss' | 'challenge' | 'rush' | 'shop' | 'sacrifice' | 'ambush';

export interface SpawnSpec {
  kind: EnemyKind;
  x: number;
  y: number;
  /** Reinforcement wave: materialises after wave 1 clears, with a floor telegraph. */
  wave?: 2;
  /** Champion variant for this spawn. */
  elite?: EliteKind;
}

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
  spawns: SpawnSpec[];
  /** The room's obstacles, from its layout. */
  blocks: Block[];
  /** A boss rush room: the phase it looks like (floors use their own phase). */
  phase?: Phase;
  /** Ambush room: two waves triggered when stepping up to the centre chest. */
  ambushWaves?: [SpawnSpec[], SpawnSpec[]];
}

export interface FloorLayout {
  seed: number;
  rooms: RoomSpec[];
  startId: number;
  bossId: number;
  itemRoomId: number;
  /** The optional challenge room: a dead end added to the 9-room tree. */
  challengeId: number;
  /** The optional extra dead-end rooms (unset when this floor has none): shop, sacrifice and ambush arena. */
  shopId?: number;
  sacrificeId?: number;
  ambushId?: number;
  /** The phase this floor is drawn for (monsters, bosses, signature tiles). */
  phase: Phase;
  /** Which floor of a descent this is (1 to DESCENT_FLOORS); unset on a plain floor and in a rush. */
  descent?: number;
  /** A boss rush: the six bosses one after the other (see rush.ts). */
  rush?: boolean;
  /** A boss rush's difficulty (see RUSH_LEVELS); unset is Normal. */
  level?: 0 | 1 | 2;
  /** Seeded item order: [0] and [1] are the item room's choice, [2] is dropped by the boss. */
  items: ItemId[];
}

export interface Pickup {
  id: number;
  kind: 'item' | 'heart' | 'exit' | 'coin' | 'armor';
  x: number;
  y: number;
  item?: ItemId;
  /** Pickups with the same choice are alternatives: taking one removes the others. */
  choice?: number;
  /** A shop price in coins, or a sacrifice price in heart containers' worth of max health (`pay: 'heart'`). */
  price?: number;
  pay?: 'coin' | 'heart';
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
  /** A solved challenge or button-cleared room: its spikes, vents and dart traps are off. */
  trapsOff?: boolean;
  /** A boss rests this many times as long as its script says between attacks (a deeper floor of a descent: less); unset is 1. */
  restScale?: number;
  /** Phase of the floor this room belongs to (for crate pests and visuals). */
  phase?: Phase;
  /** Health multiplier for ordinary monsters spawned mid-room (wave 2, ambush waves). */
  hpScale?: number;
  /** Reinforcement spawns waiting to teleport in once the current wave clears. */
  pendingWave?: SpawnSpec[];
  /** Ticks left of the floor summon telegraph before `pendingWave` spawns. */
  waveWarn?: number;
  /** Ambush room lifecycle: open until triggered, then two waves, then done. */
  ambush?: 'waiting' | 'wave1' | 'wave2' | 'done';
  /** Second wave held in reserve for an ambush room. */
  ambushNext?: SpawnSpec[];
  /** Out-of-combat sprint enabled (set by floorSim when a room is cleared and safe). */
  sprint?: boolean;
  /** Things worth showing (a reaction's name, a crit, a close call, warps, blasts); only recorded while the client has set this array, and it empties it. */
  events?: SimEvent[];
}

export type SimEvent =
  | { t: 'react'; name: string; x: number; y: number; good: boolean }
  | { t: 'crit'; x: number; y: number }
  | { t: 'graze'; x: number; y: number }
  | { t: 'proc'; name: string; x: number; y: number }
  | { t: 'kill'; x: number; y: number }
  | { t: 'warp'; x: number; y: number; toX: number; toY: number }
  | { t: 'barrel'; x: number; y: number }
  | { t: 'cracked'; x: number; y: number }
  | { t: 'wave'; x: number; y: number };
