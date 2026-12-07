import { describe, it, expect } from 'vitest';
import { createRoom, spawnEnemy, step, DEFAULT_STATS, ROOM_W, ROOM_H, type Input, type RoomState, type Stats } from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const stats = (s: Partial<Stats>): Stats => ({ ...DEFAULT_STATS, ...s });
/** A room with no starting monsters, the player at the centre, and one monster of the kind where asked. */
const roomWith = (kind: Parameters<typeof spawnEnemy>[1], dx: number, dy = 0): { room: RoomState; id: number } => {
  const room = createRoom(1, DEFAULT_STATS);
  room.enemies = [];
  const e = spawnEnemy(room, kind, ROOM_W / 2 + dx, ROOM_H / 2 + dy);
  return { room, id: e.id };
};
const shootAt = (room: RoomState, id: number): Input => {
  const e = room.enemies.find((x) => x.id === id)!;
  return { moveX: 0, moveY: 0, aimX: e.x - room.player.x, aimY: e.y - room.player.y };
};
const enemy = (room: RoomState, id: number) => room.enemies.find((x) => x.id === id);

describe('elements on the floor', () => {
  it('fire keeps hurting a monster after the shot, and can finish it', () => {
    const { room, id } = roomWith('chaser', 60);
    const s = stats({ fire: 1, fireDelay: 100, damage: 0.5 });
    step(room, shootAt(room, id), s);
    for (let i = 0; i < 60; i++) step(room, idle, s);
    const e = enemy(room, id);
    expect(e?.fx?.burn).toBeGreaterThan(0);
    expect(e === undefined || e.hp < 3 - 0.5).toBe(true);
  });

  it('a frozen monster stands still and does not hurt on touch', () => {
    const { room, id } = roomWith('chaser', 40);
    enemy(room, id)!.fx = { frozen: 30 };
    const x0 = enemy(room, id)!.x;
    for (let i = 0; i < 20; i++) step(room, idle, DEFAULT_STATS);
    expect(enemy(room, id)!.x).toBe(x0);
    enemy(room, id)!.x = room.player.x + 5;
    enemy(room, id)!.y = room.player.y;
    enemy(room, id)!.fx = { frozen: 30 };
    step(room, idle, DEFAULT_STATS);
    expect(room.player.hp).toBe(DEFAULT_STATS.maxHp);
  });

  it('a slowed monster covers half the ground', () => {
    const a = roomWith('chaser', 80), b = roomWith('chaser', 80);
    enemy(b.room, b.id)!.fx = { ice: 100 };
    for (let i = 0; i < 20; i++) {
      step(a.room, idle, DEFAULT_STATS);
      step(b.room, idle, DEFAULT_STATS);
    }
    const run = (r: RoomState, id: number) => 80 - (enemy(r, id)!.x - ROOM_W / 2);
    expect(run(b.room, b.id)).toBeCloseTo(run(a.room, a.id) / 2, 1);
  });

  it('a frightened monster runs away instead of attacking', () => {
    const { room, id } = roomWith('chaser', 40);
    enemy(room, id)!.fx = { fear: 60 };
    const d0 = Math.hypot(enemy(room, id)!.x - room.player.x, enemy(room, id)!.y - room.player.y);
    for (let i = 0; i < 20; i++) step(room, idle, DEFAULT_STATS);
    const d1 = Math.hypot(enemy(room, id)!.x - room.player.x, enemy(room, id)!.y - room.player.y);
    expect(d1).toBeGreaterThan(d0 + 5);
  });

  it('knock shoves a monster along the shot, but never a boss', () => {
    const { room, id } = roomWith('orc', 50);
    const s = stats({ knock: 3, fireDelay: 100 });
    // The orc walks at the player; compare with a run without knock.
    const base = roomWith('orc', 50);
    step(room, shootAt(room, id), s);
    step(base.room, shootAt(base.room, base.id), DEFAULT_STATS);
    for (let i = 0; i < 10; i++) {
      step(room, idle, s);
      step(base.room, idle, DEFAULT_STATS);
    }
    expect(enemy(room, id)!.x).toBeGreaterThan(enemy(base.room, base.id)!.x);
    const boss = roomWith('ogre', 50);
    const b = roomWith('ogre', 50);
    step(boss.room, shootAt(boss.room, boss.id), s);
    step(b.room, shootAt(b.room, b.id), DEFAULT_STATS);
    for (let i = 0; i < 10; i++) {
      step(boss.room, idle, s);
      step(b.room, idle, DEFAULT_STATS);
    }
    expect(enemy(boss.room, boss.id)!.x).toBeCloseTo(enemy(b.room, b.id)!.x, 5);
  });

  it('shock arcs to a neighbour for part of the damage, and further with chain', () => {
    const room = createRoom(1, DEFAULT_STATS);
    room.enemies = [];
    const a = spawnEnemy(room, 'chaser', ROOM_W / 2 + 60, ROOM_H / 2);
    const b = spawnEnemy(room, 'chaser', ROOM_W / 2 + 60, ROOM_H / 2 + 30);
    const c = spawnEnemy(room, 'chaser', ROOM_W / 2 + 60, ROOM_H / 2 + 60);
    for (const e of [a, b, c]) e.timer = 1e9;
    const s = stats({ shock: 1, chain: 1, fireDelay: 100, damage: 2 });
    step(room, { moveX: 0, moveY: 0, aimX: 1, aimY: 0 }, s);
    for (let i = 0; i < 20; i++) step(room, idle, s);
    const hp = (e: { id: number }) => room.enemies.find((x) => x.id === e.id)?.hp ?? 0;
    expect(hp(a)).toBeLessThan(3);
    expect(hp(b)).toBeCloseTo(3 - 1, 5);
    expect(hp(c)).toBeCloseTo(3 - 0.7, 5);
  });

  it('wet and shock in one build: the first hit is a Curto-Circuito', () => {
    const { room, id } = roomWith('orc', 60);
    room.events = [];
    const s = stats({ wet: 1, shock: 1, fireDelay: 100, damage: 1 });
    step(room, shootAt(room, id), s);
    for (let i = 0; i < 20; i++) step(room, idle, s);
    expect(room.events.some((e) => e.t === 'react' && e.name === 'Curto-Circuito')).toBe(true);
  });
});
