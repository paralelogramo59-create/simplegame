import { schema, t, type SchemaType } from '@colyseus/schema';

export const PlayerState = schema({
  connected: t.boolean().default(true),
}, 'PlayerState');
export type PlayerState = SchemaType<typeof PlayerState>;

export const MatchState = schema({
  players: t.map(PlayerState),
}, 'MatchState');
export type MatchState = SchemaType<typeof MatchState>;
