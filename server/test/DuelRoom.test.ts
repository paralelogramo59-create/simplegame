import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { boot, type ColyseusTestServer } from '@colyseus/testing';
import { matchMaker } from 'colyseus';
import { arenaFor, computeStats, reachableItems, statusMask, statusesOfMask, DEFAULT_STATS, DUEL_SPAWN, ITEMS, PROTOCOL_VERSION, VERSION_MISMATCH, type ItemId } from '@simplegame/shared';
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

type Timing = Partial<Pick<DuelRoom, 'countdownMs' | 'idleMs' | 'reconnectS' | 'roundOverMs'>>;
/** The parts of an SDK room these tests use. */
interface Sdk {
  sessionId: string;
  send(type: string, message?: unknown): void;
  input(options?: object): any;
  leave(consented?: boolean): Promise<unknown>;
  reconnection: { enabled: boolean; minUptime: number };
}

describe('DuelRoom', () => {
  let colyseus: ColyseusTestServer;
  beforeAll(async () => { colyseus = await boot(app); });
  afterAll(async () => { await colyseus.shutdown(); });
  beforeEach(async () => { await colyseus.cleanup(); });

  /** Two players in a room of the given mode, playing round 1's floor. */
  const floorRoom = async (mode: 'single' | 'bo3' = 'single', timing: Timing = {}) => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', mode });
    Object.assign(room, { countdownMs: 30, roundOverMs: 30 }, timing);
    const a = await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Ana' });
    const b = await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Bia' });
    await until(() => room.state.phase === 'floor');
    return { room, a, b };
  };
  /** Both players report their floor; resolves once the duel is on. */
  const finishFloors = async (room: DuelRoom, a: Sdk, b: Sdk, aDone: object = {}, bDone: object = {}) => {
    a.send('floorDone', { items: [], died: false, ...aDone });
    b.send('floorDone', { items: [], died: false, ...bDone });
    await until(() => room.state.phase === 'fight');
  };
  const fightingRoom = async (timing: Timing = {}, mode: 'single' | 'bo3' = 'single') => {
    const { room, a, b } = await floorRoom(mode, timing);
    await finishFloors(room, a, b);
    return { room, a, b };
  };
  /** Ends the current duel round with `winner` knocking `loser` out. */
  const knockOut = async (room: DuelRoom, winner: Sdk, loser: Sdk) => {
    const target = room.sim.players.find((p) => p.id === loser.sessionId)!;
    target.hp = 1;
    target.invuln = 0;
    room.sim.bullets.push({ id: 900 + room.state.round, owner: winner.sessionId, x: target.x - 6, y: target.y, vx: 140, vy: 0, ttl: 10, radius: 2, damage: 1, pierce: 0, hits: [] });
    await until(() => room.state.phase === 'roundOver');
  };
  /** Sends one input frame per server tick, as a real client does. */
  const sendPaced = async (client: Sdk, count: number, data: Record<string, number>) => {
    const input = client.input();
    for (let i = 0; i < count; i++) {
      Object.assign(input.data, { moveX: 0, moveY: 0, aimX: 0, aimY: 0 }, data);
      input.send();
      await sleep(1000 / 30);
    }
  };
  /** Sends `count` input frames with the given fields, all at once (a burst). */
  const send = (client: Sdk, count: number, data: Record<string, number>) => {
    const input = client.input();
    for (let i = 0; i < count; i++) {
      Object.assign(input.data, { moveX: 0, moveY: 0, aimX: 0, aimY: 0 }, data);
      input.send();
    }
  };

  /** Both fighters go down on the same tick. */
  const drawRound = async (room: DuelRoom) => {
    for (const p of room.sim.players) {
      p.hp = 1;
      p.invuln = 0;
      const other = room.sim.players.find((q) => q.id !== p.id)!;
      room.sim.bullets.push({ id: 800 + room.sim.nextId++, owner: other.id, x: p.x - 6, y: p.y, vx: 140, vy: 0, ttl: 10, radius: 2, damage: 1, pierce: 0, hits: [] });
    }
    await until(() => room.state.phase === 'roundOver');
  };

  it('lists itself in the lobby with host and mode, and leaves the list when full', async () => {
    const lobby = await colyseus.sdk.joinOrCreate('lobby', { filter: { name: 'duel' } });
    const added = lobby.waitForMessage('+');
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', mode: 'bo3' });
    const [roomId, listed] = await added;
    expect(roomId).toBe(room.roomId);
    expect(listed.metadata).toEqual({ host: 'Ana', mode: 'bo3' });
    await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Ana' });
    const removed = lobby.waitForMessage('-');
    await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Bia' });
    expect(await removed).toBe(room.roomId);
  });

  it('a private room (invite) never reaches the lobby list, but joins by id and plays', async () => {
    const lobby = await colyseus.sdk.joinOrCreate('lobby', { filter: { name: 'duel' } });
    const seen: string[] = [];
    lobby.onMessage('+', ([id]: [string]) => seen.push(id));
    const hidden = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', private: true });
    const open = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Caio' });
    await until(() => seen.includes(open.roomId));
    await colyseus.connectTo(hidden, { v: PROTOCOL_VERSION, name: 'Ana' });
    await colyseus.connectTo(hidden, { v: PROTOCOL_VERSION, name: 'Bia' });
    expect(hidden.state.phase).toBe('floor');
    await sleep(50);
    expect(seen).not.toContain(hidden.roomId);
  });

  it('starts round 1 on a seeded floor when the second player joins, and locks', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', mode: 'bo3' });
    await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Ana' });
    expect(room.state.phase).toBe('waiting');
    await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Bia' });
    expect(room.state.phase).toBe('floor');
    expect(room.state.round).toBe(1);
    expect(room.state.mode).toBe('bo3');
    expect(typeof room.state.seed).toBe('number');
    expect(room.locked).toBe(true);
    expect([...room.state.players.values()].map((p) => p.name).sort()).toEqual(['Ana', 'Bia']);
  });

  it('records floor progress, clamped', async () => {
    const { room, a } = await floorRoom();
    a.send('progress', { cleared: 4, active: true });
    await until(() => room.state.players.get(a.sessionId)!.cleared === 4);
    a.send('progress', { cleared: 99, active: false });
    await until(() => room.state.players.get(a.sessionId)!.cleared === 9);
  });

  it('duels with each player\'s validated build', async () => {
    const { room, a, b } = await floorRoom();
    const [first] = reachableItems(room.state.players.get(a.sessionId)!.seed);
    const other = (Object.keys(ITEMS) as ItemId[]).find((id) => !reachableItems(room.state.players.get(b.sessionId)!.seed).includes(id))!;
    await finishFloors(room, a, b, { items: [first, 'espada', first] }, { items: [other], died: true });
    const simA = room.sim.players.find((p) => p.id === a.sessionId)!;
    const simB = room.sim.players.find((p) => p.id === b.sessionId)!;
    expect(simA.stats).toEqual(computeStats(DEFAULT_STATS, [first]));
    expect(simB.stats).toEqual(DEFAULT_STATS);
    expect(simB.hp).toBe(3);
    expect([...room.state.players.get(a.sessionId)!.items]).toEqual([first]);
    expect([...room.state.players.get(b.sessionId)!.items]).toEqual([]);
    expect(room.state.players.get(a.sessionId)!.speed).toBe(simA.stats.speed);
  });

  it('shows the duel health of each player from the countdown on', async () => {
    const { room, a, b } = await floorRoom('single', { countdownMs: 900 });
    a.send('floorDone', { items: [], died: true });
    b.send('floorDone', { items: [], died: false });
    await until(() => room.state.phase === 'countdown');
    await sleep(50);
    expect(room.state.players.get(a.sessionId)!.hp).toBe(3);
    expect(room.state.players.get(b.sessionId)!.hp).toBe(6);
  });

  it('starts each duel without inputs left over from before it', async () => {
    const { room, a, b } = await floorRoom('bo3', { countdownMs: 300 });
    await finishFloors(room, a, b);
    await knockOut(room, a, b);
    send(a, 6, { moveX: 1 });
    await until(() => room.state.phase === 'floor');
    a.send('floorDone', { items: [], died: false });
    b.send('floorDone', { items: [], died: false });
    await until(() => room.state.phase === 'fight', 3000);
    await sleep(150);
    expect(room.state.players.get(a.sessionId)!.x).toBe(DUEL_SPAWN[0].x);
  });

  it('refuses a third player', async () => {
    const { room } = await fightingRoom();
    await expect(colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Cris' })).rejects.toThrow();
    expect(room.state.players.size).toBe(2);
    expect(room.state.phase).toBe('fight');
  });

  it('moves only the player who sent input, never faster than their speed', async () => {
    const { room, a } = await fightingRoom();
    await sendPaced(a, 10, { moveX: 127 });
    await sleep(150);
    const pa = room.state.players.get(a.sessionId)!;
    const pb = [...room.state.players.entries()].find(([id]) => id !== a.sessionId)![1];
    expect(pa.x).toBeCloseTo(DUEL_SPAWN[0].x + (10 * 70) / 30, 1);
    expect(pb.x).toBe(DUEL_SPAWN[1].x);
  });

  it('single mode: a knockout shows the round result, then ends the match', async () => {
    const { room, a, b } = await fightingRoom();
    await knockOut(room, a, b);
    expect(room.state.roundWinner).toBe(a.sessionId);
    expect(room.state.players.get(a.sessionId)!.wins).toBe(1);
    await until(() => room.state.phase === 'over');
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.reason).toBe('ko');
  });

  it('best of 3: a new floor and fresh builds each round, two wins end the match', async () => {
    const { room, a, b } = await floorRoom('bo3');
    const firstSeed = room.state.seed;
    await finishFloors(room, a, b, { items: reachableItems(room.state.players.get(a.sessionId)!.seed).slice(0, 1) });
    await knockOut(room, a, b);
    await until(() => room.state.phase === 'floor');
    expect(room.state.round).toBe(2);
    expect(room.state.seed).not.toBe(firstSeed);
    expect([...room.state.players.get(a.sessionId)!.items]).toEqual([]);
    expect(room.state.players.get(a.sessionId)!.floorDone).toBe(false);
    await finishFloors(room, a, b);
    await knockOut(room, a, b);
    await until(() => room.state.phase === 'over');
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.players.get(a.sessionId)!.wins).toBe(2);
  });

  it('best of 3: a drawn round scores nobody and the match goes on', async () => {
    const { room } = await fightingRoom({}, 'bo3');
    for (const p of room.sim.players) {
      p.hp = 1;
      p.invuln = 0;
      const other = room.sim.players.find((q) => q.id !== p.id)!;
      room.sim.bullets.push({ id: 800 + room.sim.nextId++, owner: other.id, x: p.x - 6, y: p.y, vx: 140, vy: 0, ttl: 10, radius: 2, damage: 1, pierce: 0, hits: [] });
    }
    await until(() => room.state.phase === 'roundOver');
    expect(room.state.roundWinner).toBe('');
    await until(() => room.state.phase === 'floor');
    expect(room.state.round).toBe(2);
    expect([...room.state.players.values()].map((p) => p.wins)).toEqual([0, 0]);
  });

  it('starts a rematch only when both players ask', async () => {
    const { room, a, b } = await fightingRoom();
    await knockOut(room, a, b);
    await until(() => room.state.phase === 'over');
    a.send('rematch');
    await until(() => room.state.players.get(a.sessionId)!.rematch === true);
    await sleep(100);
    expect(room.state.phase).toBe('over');
    b.send('rematch');
    await until(() => room.state.phase === 'floor');
    expect(room.state.round).toBe(1);
    expect([...room.state.players.values()].map((p) => p.wins)).toEqual([0, 0]);
  });

  it('keeps a scoreboard of matches won in the room across rematches', async () => {
    const { room, a, b } = await fightingRoom();
    await knockOut(room, a, b);
    await until(() => room.state.phase === 'over');
    const series = () => [a, b].map((c) => room.state.players.get(c.sessionId)!.series);
    expect(series().reduce((x, y) => x + y, 0)).toBe(1);
    const first = series();
    a.send('rematch');
    b.send('rematch');
    await until(() => room.state.phase === 'floor');
    expect(series()).toEqual(first);
    expect([...room.state.players.values()].map((p) => p.wins)).toEqual([0, 0]);
  });

  it('ends the match when a player leaves during the floor', async () => {
    const { room, a, b } = await floorRoom();
    await b.leave();
    await until(() => room.state.phase === 'over');
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.reason).toBe('saiu');
  });

  it('marks a player who left mid-match and refuses a rematch against them', async () => {
    const { room, a, b } = await floorRoom();
    await b.leave();
    await until(() => room.state.phase === 'over');
    expect(room.state.players.get(b.sessionId)?.left).toBe(true);
    a.send('rematch');
    await sleep(200);
    expect(room.state.players.get(a.sessionId)!.rematch).toBe(false);
    expect(room.state.phase).toBe('over');
  });

  it('ends as a draw when a player who finished the floor leaves while the rival still plays it', async () => {
    const { room, a, b } = await floorRoom();
    a.send('floorDone', { items: [], died: false });
    await until(() => room.state.players.get(a.sessionId)!.floorDone);
    await a.leave();
    await until(() => room.state.phase === 'over');
    expect(room.state.winner).toBe('');
    expect(room.state.reason).toBe('saiu');
    expect(room.state.players.has(b.sessionId)).toBe(true);
  });

  it('gives the win to the player who stays when the other leaves during the countdown', async () => {
    const { room, a, b } = await floorRoom('single', { countdownMs: 5000 });
    a.send('floorDone', { items: [], died: false });
    b.send('floorDone', { items: [], died: false });
    await until(() => room.state.phase === 'countdown');
    await b.leave();
    await until(() => room.state.phase === 'over');
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.reason).toBe('saiu');
  });

  it('keeps a decided result when the winner leaves during the round result', async () => {
    const { room, a, b } = await fightingRoom({ roundOverMs: 5000 });
    await knockOut(room, a, b);
    await a.leave();
    await until(() => room.state.phase === 'over');
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.reason).toBe('ko');
  });

  it('best of 3: leaving during the round result of an open match forfeits it', async () => {
    const { room, a, b } = await fightingRoom({ roundOverMs: 5000 }, 'bo3');
    await knockOut(room, a, b);
    await a.leave();
    await until(() => room.state.phase === 'over');
    expect(room.state.winner).toBe(b.sessionId);
    expect(room.state.reason).toBe('saiu');
  });

  it('single mode: a drawn duel ends the match with no winner', async () => {
    const { room } = await fightingRoom();
    await drawRound(room);
    await until(() => room.state.phase === 'over');
    expect(room.state.winner).toBe('');
    expect(room.state.reason).toBe('ko');
  });

  it('best of 3: stops after round 5 and gives the match to whoever has more wins', async () => {
    const { room, a, b } = await floorRoom('bo3');
    for (let round = 1; round <= 4; round++) {
      await finishFloors(room, a, b);
      await drawRound(room);
      await until(() => room.state.phase === 'floor');
    }
    await finishFloors(room, a, b);
    expect(room.state.round).toBe(5);
    await knockOut(room, a, b);
    await until(() => room.state.phase === 'over');
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.players.get(a.sessionId)!.wins).toBe(1);
  });

  it('ignores a floor report sent twice, or outside the floor', async () => {
    const { room, a, b } = await floorRoom();
    const [item] = reachableItems(room.state.players.get(a.sessionId)!.seed);
    a.send('floorDone', { items: [], died: false });
    a.send('floorDone', { items: [item], died: true });
    await until(() => room.state.players.get(a.sessionId)!.floorDone);
    await sleep(100);
    expect([...room.state.players.get(a.sessionId)!.items]).toEqual([]);
    expect(room.state.players.get(a.sessionId)!.died).toBe(false);
    b.send('floorDone', { items: [], died: false });
    await until(() => room.state.phase === 'fight');
    b.send('floorDone', { items: [item], died: true });
    await sleep(100);
    expect(room.state.phase).toBe('fight');
    expect([...room.state.players.get(b.sessionId)!.items]).toEqual([]);
  });

  it('gives each player their own floor seed every round', async () => {
    const { room, a, b } = await floorRoom('bo3');
    const seedA = room.state.players.get(a.sessionId)!.seed;
    const seedB = room.state.players.get(b.sessionId)!.seed;
    expect(seedA).not.toBe(0);
    expect(seedB).not.toBe(0);
    expect(seedA).not.toBe(seedB);
    await finishFloors(room, a, b);
    await knockOut(room, a, b);
    await until(() => room.state.phase === 'floor');
    expect(room.state.players.get(a.sessionId)!.seed).not.toBe(seedA);
    expect(room.state.players.get(a.sessionId)!.seed).not.toBe(room.state.players.get(b.sessionId)!.seed);
  });

  it("validates each build against that player's own floor", async () => {
    const { room, a } = await floorRoom();
    const mine = reachableItems(room.state.players.get(a.sessionId)!.seed);
    const notMine = (Object.keys(ITEMS) as ItemId[]).find((id) => !mine.includes(id))!;
    a.send('floorDone', { items: [notMine, mine[2]], died: false });
    await until(() => room.state.players.get(a.sessionId)!.floorDone);
    expect([...room.state.players.get(a.sessionId)!.items]).toEqual([mine[2]]);
  });

  it('keeps the floor seed of a player who drops during the floor and returns', async () => {
    const { room, b } = await floorRoom();
    const seed = room.state.players.get(b.sessionId)!.seed;
    b.reconnection.minUptime = 0;
    b.leave(false);
    await until(() => room.state.players.get(b.sessionId)?.connected === false);
    await until(() => room.state.players.get(b.sessionId)?.connected === true, 5000);
    expect(room.state.players.get(b.sessionId)!.seed).toBe(seed);
  });

  it('refuses a client of another version, with no room left listed', async () => {
    await expect(colyseus.sdk.create('duel', { name: 'Velho', mode: 'single', v: 1 } as never)).rejects.toMatchObject({ code: VERSION_MISMATCH });
    await sleep(300);
    expect(await matchMaker.query({ name: 'duel' })).toHaveLength(0);
  });

  it('a player with Escudo starts the duel shielded and the first rival hit only breaks it', async () => {
    const { room, a, b } = await floorRoom();
    let seed = 1;
    while (!reachableItems(seed).includes('escudo')) seed++;
    room.state.players.get(b.sessionId)!.seed = seed;
    await finishFloors(room, a, b, {}, { items: ['escudo'] });
    expect(room.state.players.get(b.sessionId)!.shield).toBe(true);
    const target = room.sim.players.find((p) => p.id === b.sessionId)!;
    target.invuln = 0;
    room.sim.bullets.push({ id: 950, owner: a.sessionId, x: target.x - 6, y: target.y, vx: 140, vy: 0, ttl: 10, radius: 2, damage: 1, pierce: 0, hits: [] });
    await until(() => room.state.players.get(b.sessionId)!.shield === false);
    expect(room.state.players.get(b.sessionId)!.hp).toBe(6);
  });

  it('refuses a client from the previous version', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', mode: 'single' });
    await expect(colyseus.connectTo(room, { v: 2, name: 'Bia' })).rejects.toMatchObject({ code: VERSION_MISMATCH });
  });

  it('a laser shot appears as a beam in the state and hurts the rival', async () => {
    const { room, a, b } = await fightingRoom();
    const shooter = room.sim.players.find((p) => p.id === a.sessionId)!;
    const target = room.sim.players.find((p) => p.id === b.sessionId)!;
    shooter.stats = { ...shooter.stats, shot: 'laser' };
    room.sim.obstacles = [];
    shooter.x = 100; shooter.y = 72;
    target.x = 160; target.y = 72;
    send(a, 1, { aimX: 1 });
    await until(() => [...room.state.beams.values()].some((x) => x.kind === 'laser' && x.owner === a.sessionId));
    await until(() => room.state.players.get(b.sessionId)!.hp < 6);
  });

  it("a charging player's charge is in the state", async () => {
    const { room, a } = await fightingRoom();
    const shooter = room.sim.players.find((p) => p.id === a.sessionId)!;
    shooter.stats = { ...shooter.stats, shot: 'botijao' };
    await sendPaced(a, 10, { aimX: 1 });
    await until(() => room.state.players.get(a.sessionId)!.charge > 0);
  });

  it("a fighter's armor and statuses are in the state, and the duel's tick runs", async () => {
    const { room, a, b } = await fightingRoom();
    const shooter = room.sim.players.find((p) => p.id === a.sessionId)!;
    const target = room.sim.players.find((p) => p.id === b.sessionId)!;
    shooter.armor = 3;
    target.fx = { burn: 600, wet: 600 };
    await until(() => room.state.players.get(a.sessionId)!.armor === 3);
    await until(() => room.state.players.get(b.sessionId)!.fx === statusMask({ burn: 1, wet: 1 }));
    expect(statusesOfMask(room.state.players.get(b.sessionId)!.fx)).toEqual(['burn', 'wet']);
    const before = room.state.tick;
    await until(() => room.state.tick > before + 5);
  });

  it('refuses a page from protocol 11 (no armor, statuses or tick in its duels)', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', mode: 'single' });
    await expect(colyseus.connectTo(room, { v: 11, name: 'Bia' })).rejects.toMatchObject({ code: VERSION_MISMATCH });
  });

  it('refuses a page from protocol 6 (floors without phases)', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', mode: 'single' });
    await expect(colyseus.connectTo(room, { v: 6, name: 'Bia' })).rejects.toMatchObject({ code: VERSION_MISMATCH });
  });

  it('refuses a page from protocol 5 (no beams in its duels)', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', mode: 'single' });
    await expect(colyseus.connectTo(room, { v: 5, name: 'Bia' })).rejects.toMatchObject({ code: VERSION_MISMATCH });
  });

  it('refuses a page from before challenge rooms (protocol 4): its floors give one item less', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', mode: 'single' });
    await expect(colyseus.connectTo(room, { v: 4, name: 'Bia' })).rejects.toMatchObject({ code: VERSION_MISMATCH });
  });

  it("builds each round's duel on that round's arena", async () => {
    const { room, a, b } = await floorRoom('bo3');
    await finishFloors(room, a, b);
    expect(room.sim.obstacles).toBe(arenaFor(room.state.seed));
    await knockOut(room, a, b);
    await until(() => room.state.phase === 'floor');
    await finishFloors(room, a, b);
    expect(room.sim.obstacles).toBe(arenaFor(room.state.seed));
  });

  it('refuses a joiner without a version', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', mode: 'single' });
    await expect(colyseus.connectTo(room, { name: 'Bia' })).rejects.toMatchObject({ code: VERSION_MISMATCH });
  });

  it('lets a player who drops during the floor come back and still report it', async () => {
    const { room, a, b } = await floorRoom();
    b.reconnection.minUptime = 0;
    b.leave(false);
    await until(() => room.state.players.get(b.sessionId)?.connected === false);
    await until(() => room.state.players.get(b.sessionId)?.connected === true, 5000);
    expect(room.state.phase).toBe('floor');
    await finishFloors(room, a, b);
    expect(room.state.phase).toBe('fight');
  });

  it('removes a player who leaves after the match, so the other sees them gone', async () => {
    const { room, a, b } = await fightingRoom();
    await knockOut(room, a, b);
    await until(() => room.state.phase === 'over');
    await b.leave();
    await until(() => room.state.players.size === 1);
    expect(room.state.players.has(a.sessionId)).toBe(true);
  });

  it('forfeits an idle player during the floor, but never one who already finished it', async () => {
    const { room, a } = await floorRoom('single', { idleMs: 300 });
    a.send('floorDone', { items: [], died: false });
    await until(() => room.state.phase === 'over', 3000);
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.reason).toBe('inativo');
  });

  it('gives the win to the player who stays when the other leaves the duel', async () => {
    const { room, a, b } = await fightingRoom();
    await b.leave();
    await until(() => room.state.phase === 'over');
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.reason).toBe('saiu');
  });

  it('forfeits a player who sends no input for idleMs during the duel', async () => {
    const { room, a } = await fightingRoom({ idleMs: 300 });
    void sendPaced(a, 25, { moveY: 1 });
    await until(() => room.state.phase === 'over', 3000);
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.reason).toBe('inativo');
  });

  it('ignores timing options sent by a client', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', mode: 'single', countdownMs: 0, idleMs: 0, reconnectS: 0, roundOverMs: 0 });
    await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Ana' });
    await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Bia' });
    await sleep(300);
    expect(room.state.phase).toBe('floor');
    expect([room.countdownMs, room.idleMs, room.reconnectS, room.roundOverMs]).toEqual([3000, 60000, 20, 3000]);
  });

  it('removes the room at once when the host drops while waiting', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', mode: 'single' });
    const a = await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Ana' });
    a.reconnection.enabled = false;
    a.leave(false);
    await sleep(300);
    expect(await matchMaker.query({ name: 'duel' })).toHaveLength(0);
  });

  it('an invite room keeps its host through a drop while waiting (sending the link), and the friend still joins', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', private: true });
    const a = await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Ana' });
    a.reconnection.minUptime = 0;
    a.leave(false);
    await until(() => room.state.players.get(a.sessionId)?.connected === false);
    await until(() => room.state.players.get(a.sessionId)?.connected === true, 5000);
    await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Bia' });
    expect(room.state.phase).toBe('floor');
  });

  it('an invite room stays joinable while its host is away', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', private: true });
    const a = await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Ana' });
    a.reconnection.enabled = false;
    a.leave(false);
    await until(() => room.state.players.get(a.sessionId)?.connected === false);
    await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Bia' });
    expect(room.state.phase).toBe('floor');
  });

  it('lets a player who drops come back and keep playing', async () => {
    const { room, b } = await fightingRoom();
    b.reconnection.minUptime = 0;
    b.leave(false);
    await until(() => room.state.players.get(b.sessionId)?.connected === false);
    await until(() => room.state.players.get(b.sessionId)?.connected === true, 5000);
    expect(room.state.phase).toBe('fight');
  });

  it('gives the win to the other player when a dropped player does not return', async () => {
    const { room, a, b } = await fightingRoom({ reconnectS: 0.3 });
    b.reconnection.enabled = false;
    b.leave(false);
    await until(() => room.state.phase === 'over', 3000);
    expect(room.state.winner).toBe(a.sessionId);
    expect(room.state.reason).toBe('conexao');
  });

  it('drops an input backlog so lag cannot build up', async () => {
    const { room, a } = await fightingRoom();
    send(a, 45, { moveX: 1 });
    await sleep(200);
    expect(room.inputs.get(a.sessionId).size).toBeLessThanOrEqual(4);
  });

  it('disappears when the host leaves while waiting', async () => {
    const room = await colyseus.createRoom<DuelRoom>('duel', { v: PROTOCOL_VERSION, name: 'Ana', mode: 'single' });
    const a = await colyseus.connectTo(room, { v: PROTOCOL_VERSION, name: 'Ana' });
    await a.leave();
    await sleep(100);
    expect(await matchMaker.query({ name: 'duel' })).toHaveLength(0);
  });
});
