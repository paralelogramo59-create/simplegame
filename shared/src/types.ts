export interface Input {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
}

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
}

export type ItemId =
  | 'cafe' | 'bota' | 'luneta' | 'pimenta' | 'coracao'
  | 'estilingue' | 'trevo' | 'agulha' | 'bigorna' | 'lupa';

export interface Player {
  x: number;
  y: number;
  hp: number;
  fireCooldown: number;
  invuln: number;
}

export type EnemyKind = 'chaser' | 'bat' | 'shooter' | 'charger' | 'boss';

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
  /** Enemy ids this bullet already hit (pierce only). */
  hits: number[];
}

export type Dir = 'up' | 'down' | 'left' | 'right';
export type RoomKind = 'start' | 'normal' | 'item' | 'boss';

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
}

export interface FloorLayout {
  seed: number;
  rooms: RoomSpec[];
  startId: number;
  bossId: number;
  itemRoomId: number;
  /** Seeded item order: [0] and [1] are the item room's choice, [2] is dropped by the boss. */
  items: ItemId[];
}

export interface Pickup {
  id: number;
  kind: 'item' | 'heart' | 'exit';
  x: number;
  y: number;
  item?: ItemId;
  /** Pickups with the same choice are alternatives: taking one removes the others. */
  choice?: number;
}

export interface RoomState {
  tick: number;
  player: Player;
  enemies: Enemy[];
  /** Player bullets. */
  bullets: Bullet[];
  enemyBullets: Bullet[];
  pickups: Pickup[];
  nextId: number;
  cleared: boolean;
  /** Ticks left during which enemies neither move nor attack. */
  grace: number;
  /** Seeded random state for in-room behaviour; advance with rand(). */
  rng: number;
}
