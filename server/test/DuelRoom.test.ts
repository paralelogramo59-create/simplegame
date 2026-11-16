import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { boot, type ColyseusTestServer } from '@colyseus/testing';
import { matchMaker } from 'colyseus';
import { DUEL_SPAWN } from '@simplegame/shared';
import app from '../src/app.config';
import type { DuelRoom } from '../src/rooms/DuelRoom';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Polls until the condition holds or the time runs out. */
async function until(cond: () => boolean, ms = 2000) {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await sleep(10);
  }
}

describe('DuelRoom', () => {
  let colyseus: ColyseusTestServer;
  beforeAll(async () => { colyseus = await boot(app); });
  afterAll(async () => { await colyseus.shutdown(); });
  beforeEach(async () => { await colyseus.cleanup(); });

  const fightingRoom = async (opts: Record<string, unknown> = {}) => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { name: 'Ana', mode: 'single', countdownMs: 30, ...opts });
    const a = await colyseus.connectTo(room, { name: 'Ana' });
    const b = await colyseus.connectTo(room, { name: 'Bia' });
    await until(() => room.state.phase === 'fight');
    return { room, a, b };
  };
  /** Sends `count` input frames with the given fields. */
  const send = (client: { input: (o?: object) => any }, count: number, data: Record<string, number>) => {
    const input = client.input();
    for (let i = 0; i < count; i++) {
      Object.assign(input.data, { moveX: 0, moveY: 0, aimX: 0, aimY: 0 }, data);
      input.send();
    }
  };

  it('lists itself in the lobby with host and mode, and leaves the list when full', async () => {
    const lobby = await colyseus.sdk.joinOrCreate('lobby', { filter: { name: 'duel' } });
    const added = lobby.waitForMessage('+');
    const room = await colyseus.createRoom<DuelRoom>('duel', { name: 'Ana', mode: 'bo3' });
    const [roomId, listed] = await added;
    expect(roomId).toBe(room.roomId);
    expect(listed.metadata).toEqual({ host: 'Ana', mode: 'bo3' });
    await colyseus.connectTo(room, { name: 'Ana' });
    const removed = lobby.waitForMessage('-');
    await colyseus.connectTo(room, { name: 'Bia' });
    expect(await removed).toBe(room.roomId);
  });

  it('counts down when the second player joins, then fights', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { name: 'Ana', mode: 'single', countdownMs: 30 });
    await colyseus.connectTo(room, { name: 'Ana' });
    expect(room.state.phase).toBe('waiting');
    await colyseus.connectTo(room, { name: 'Bia' });
    expect(room.state.phase).toBe('countdown');
    await until(() => room.state.phase === 'fight');
    expect([...room.state.players.values()].map((p) => p.name).sort()).toEqual(['Ana', 'Bia']);
  });

  it('refuses a third player', async () => {
    const { room } = await fightingRoom();
    await expect(colyseus.connectTo(room, { name: 'Cris' })).rejects.toThrow();
    expect(room.state.players.size).toBe(2);
    expect(room.state.phase).toBe('fight');
  });

  it('moves only the player who sent input, never faster than their speed', async () => {
    const { room, a } = await fightingRoom();
    send(a, 10, { moveX: 127 });
    await until(() => room.sim.tick >= 12);
    await sleep(100);
    const pa = room.state.players.get(a.sessionId)!;
    const pb = [...room.state.players.entries()].find(([id]) => id !== a.sessionId)![1];
    expect(pa.x).toBeCloseTo(DUEL_SPAWN[0].x + (10 * 70) / 30, 1);
    expect(pb.x).toBe(DUEL_SPAWN[1].x);
  });

  it('ends with a knockout and names the winner', async () => {
    const { room, a, b } = await fightingRoom();
    const target = room.sim.players.find((p) => p.id === b.sessionId)!;
    target.hp = 1;
    room.sim.bullets.push({ id: 999, owner: a.sessionId, x: target.x - 6, y: target.y, vx: 140, vy: 0, ttl: 10, radius: 2, damage: 1, pierce: 0, hits: [] });
    await until(() => room.state.phase === 'over');
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.reason).toBe('ko');
  });

  it('gives the win to the player who stays when the other leaves', async () => {
    const { room, a, b } = await fightingRoom();
    await b.leave();
    await until(() => room.state.phase === 'over');
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.reason).toBe('saiu');
  });

  it('forfeits a player who sends no input for idleMs', async () => {
    const { room, a } = await fightingRoom({ idleMs: 300 });
    send(a, 25, { moveY: 1 });
    await until(() => room.state.phase === 'over', 3000);
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.reason).toBe('inativo');
  });

  it('disappears when the host leaves while waiting', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { name: 'Ana', mode: 'single' });
    const a = await colyseus.connectTo(room, { name: 'Ana' });
    await a.leave();
    await sleep(100);
    expect(await matchMaker.query({ name: 'duel' })).toHaveLength(0);
  });
});
