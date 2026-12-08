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
  invuln: t.uint8().default(0),
  /** Escudo is up (both phones draw the bubble). */
  shield: t.boolean().default(false),
  /** Botijão: how far the gas beam is charged (0 to CHARGE_TICKS); both phones draw the glow. */
  charge: t.uint8().default(0),
  /** Blue half hearts left: they soak hits before health does. */
  armor: t.uint8().default(0),
  /** Burn, poison, ice and the like on this fighter: a bit each, in the order of STATUSES. */
  fx: t.uint16().default(0),
  /** px/s; the client's prediction step reads it. */
  speed: t.float32(),
  connected: t.boolean().default(true),
  /** Round wins in this match. */
  wins: t.uint8().default(0),
  /** Matches won in this room, kept across rematches (the room's scoreboard). */
  series: t.uint8().default(0),
  /** This player's floor seed for the current round; each player gets their own floor. */
  seed: t.uint32().default(0),
  /** This round's floor: reported finished, died on it, rooms cleared, validated items. */
  floorDone: t.boolean().default(false),
  died: t.boolean().default(false),
  cleared: t.uint8().default(0),
  items: t.array('string'),
  /** Asked for a rematch on the results screen. */
  rematch: t.boolean().default(false),
  /** Left (or lost the connection) mid-match; kept so the results can still show their build. */
  left: t.boolean().default(false),
}, 'DuelPlayerState');
export type DuelPlayerState = SchemaType<typeof DuelPlayerState>;

export const DuelBulletState = schema({
  x: t.float32(),
  y: t.float32(),
  owner: t.string(),
  radius: t.float32(),
}, 'DuelBulletState');
export type DuelBulletState = SchemaType<typeof DuelBulletState>;

/** A laser, bolt segment, gas beam or blast (a circle at x1, y1 of diameter `width`), while it shows. */
export const DuelBeamState = schema({
  kind: t.string(),
  x1: t.float32(),
  y1: t.float32(),
  x2: t.float32(),
  y2: t.float32(),
  width: t.float32(),
  owner: t.string(),
}, 'DuelBeamState');
export type DuelBeamState = SchemaType<typeof DuelBeamState>;

export const DuelState = schema({
  /** 'waiting' | 'floor' | 'countdown' | 'fight' | 'roundOver' | 'over' */
  phase: t.string().default('waiting'),
  /** 'single' | 'bo3' */
  mode: t.string().default('single'),
  round: t.uint8().default(0),
  /** This round's seed: tells rounds apart (each player's floor has its own seed). */
  seed: t.uint32().default(0),
  /** Winner of the round just played; '' on a draw. */
  roundWinner: t.string(),
  countdown: t.uint8().default(0),
  /** The duel's own tick, so both phones place the circling bodies where the server has them. */
  tick: t.uint32().default(0),
  /** Session id of the winner; '' while running or on a draw. */
  winner: t.string(),
  /** Why it ended: 'ko' | 'saiu' | 'conexao' | 'inativo'. */
  reason: t.string(),
  players: t.map(DuelPlayerState),
  bullets: t.map(DuelBulletState),
  beams: t.map(DuelBeamState),
}, 'DuelState');
export type DuelState = SchemaType<typeof DuelState>;
