import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { boot, type ColyseusTestServer } from '@colyseus/testing';
import app from '../src/app.config';

describe('MatchRoom', () => {
  let colyseus: ColyseusTestServer;
  beforeAll(async () => { colyseus = await boot(app); });
  afterAll(async () => { await colyseus.shutdown(); });
  beforeEach(async () => { await colyseus.cleanup(); });

  it('tracks each player that joins', async () => {
    const room = await colyseus.createRoom('match', {});
    const a = await colyseus.connectTo(room);
    const b = await colyseus.connectTo(room);
    await room.waitForNextPatch();
    expect(room.state.players.size).toBe(2);
    expect(room.state.players.get(a.sessionId)?.connected).toBe(true);
    expect(room.state.players.has(b.sessionId)).toBe(true);
  });

  it('removes a player that leaves', async () => {
    const room = await colyseus.createRoom('match', {});
    const a = await colyseus.connectTo(room);
    const b = await colyseus.connectTo(room);
    await a.leave();
    await room.waitForNextPatch();
    expect(room.state.players.size).toBe(1);
    expect(room.state.players.has(b.sessionId)).toBe(true);
  });

  it('refuses a third player and keeps the first two', async () => {
    const room = await colyseus.createRoom('match', {});
    await colyseus.connectTo(room);
    await colyseus.connectTo(room);
    await expect(colyseus.connectTo(room)).rejects.toThrow();
    expect(room.state.players.size).toBe(2);
  });
});
