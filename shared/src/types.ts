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

export interface Enemy {
  id: number;
  kind: 'chaser';
  x: number;
  y: number;
  hp: number;
}

export interface Bullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl: number;
}

export interface RoomState {
  tick: number;
  player: Player;
  enemies: Enemy[];
  bullets: Bullet[];
  nextId: number;
  cleared: boolean;
}
