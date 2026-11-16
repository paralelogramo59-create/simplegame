import { schema, t, type SchemaType } from '@colyseus/schema';

/** One fixed step of a player's controls. Flat primitives only (Colyseus input rule). */
export const DuelInput = schema({
  moveX: t.float32(),
  moveY: t.float32(),
  aimX: t.float32(),
  aimY: t.float32(),
}, 'DuelInput');
export type DuelInput = SchemaType<typeof DuelInput>;

export const DuelPlayerState = schema({
  name: t.string(),
  x: t.float32(),
  y: t.float32(),
  hp: t.float32(),
  maxHp: t.float32(),
  invuln: t.uint8(),
  /** px/s; the client's prediction step reads it. */
  speed: t.float32(),
  connected: t.boolean().default(true),
}, 'DuelPlayerState');
export type DuelPlayerState = SchemaType<typeof DuelPlayerState>;

export const DuelBulletState = schema({
  x: t.float32(),
  y: t.float32(),
  owner: t.string(),
}, 'DuelBulletState');
export type DuelBulletState = SchemaType<typeof DuelBulletState>;

export const DuelState = schema({
  /** 'waiting' | 'countdown' | 'fight' | 'over' */
  phase: t.string().default('waiting'),
  countdown: t.uint8(),
  /** Session id of the winner; '' while running or on a draw. */
  winner: t.string(),
  /** Why it ended: 'ko' | 'saiu' | 'conexao' | 'inativo'. */
  reason: t.string(),
  players: t.map(DuelPlayerState),
  bullets: t.map(DuelBulletState),
}, 'DuelState');
export type DuelState = SchemaType<typeof DuelState>;
