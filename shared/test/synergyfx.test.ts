import { describe, it, expect } from 'vitest';
import {
  createRoom, spawnEnemy, step, computeStats, DEFAULT_STATS, CHARGE_TICKS, GAS_TICKS, ROOM_W, ROOM_H, TILE, KILL_HEAL_EVERY, SYNERGIES,
  type Input, type ItemId, type RoomState, type Stats,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const east: Input = { moveX: 0, moveY: 0, aimX: 1, aimY: 0 };
const withItems = (items: ItemId[], extra: Partial<Stats> = {}): Stats => ({ ...computeStats(DEFAULT_STATS, items), ...extra });
const quiet = (stats: Stats): RoomState => {
  const room = createRoom(1, stats);
  room.enemies = [];
  room.player.x = ROOM_W / 2;
  room.player.y = ROOM_H / 2;
  return room;
};
const still = (room: RoomState, x: number, y: number, hp = 50) => {
  const e = spawnEnemy(room, 'shooter', x, y);
  e.hp = hp;
  e.timer = 1e9;
  return e;
};

describe('Espelho (laser + bounce)', () => {
  it('the laser carries on after a wall, once, and does not hit the same monster twice', () => {
    const stats = withItems(['laser', 'ricochete']);
    expect(stats.syn).toContain('espelho');
    const room = quiet(stats);
    const target = still(room, ROOM_W - TILE - 10, ROOM_H / 2);
    step(room, east, stats);
    const lasers = room.beams.filter((b) => b.kind === 'laser');
    expect(lasers).toHaveLength(2);
    expect(lasers[0].x2).toBeCloseTo(ROOM_W - TILE, 3);
    expect(lasers[1].x1).toBeCloseTo(ROOM_W - TILE, 3);
    expect(lasers[1].x2).toBeLessThan(lasers[1].x1);
    // Range 130 from the middle: 104 to the wall, 26 back.
    expect(lasers[1].x1 - lasers[1].x2).toBeCloseTo(130 - (ROOM_W - TILE - ROOM_W / 2), 3);
    expect(50 - target.hp).toBeCloseTo(stats.damage, 3);
  });
  it('a plain laser stops at the wall', () => {
    const stats = withItems(['laser']);
    const room = quiet(stats);
    step(room, east, stats);
    expect(room.beams.filter((b) => b.kind === 'laser')).toHaveLength(1);
  });
  it('an angled laser reflects with the right angle', () => {
    const stats = withItems(['laser', 'ricochete'], { range: 400 });
    const room = quiet(stats);
    step(room, { ...idle, aimX: 1, aimY: 1 }, stats);
    const [a, b] = room.beams.filter((x) => x.kind === 'laser');
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    // 45 degrees down-right hits the floor of the room first (the room is wider than tall) and goes up-right.
    expect(b.x2).toBeGreaterThan(b.x1);
    expect(b.y2).toBeLessThan(b.y1);
  });
});

describe('Vazamento / Faísca no Gás (gas that blasts where it ends)', () => {
  const fireGas = (items: ItemId[]) => {
    const stats = withItems(items, { damage: 2 });
    const room = quiet(stats);
    // Off the line of the jet, but inside the blast where the jet ends (on the wall to the east).
    const near = still(room, ROOM_W - TILE - 8, ROOM_H / 2 + 14);
    for (let i = 0; i < CHARGE_TICKS; i++) step(room, east, stats);
    step(room, idle, stats);
    expect(room.beams.some((b) => b.kind === 'botijao')).toBe(true);
    let afterJet = 50;
    for (let i = 0; i < GAS_TICKS + 4; i++) {
      step(room, idle, stats);
      if (room.beams.every((b) => b.kind !== 'botijao') && afterJet === 50) afterJet = near.hp;
    }
    return { near, room, stats, afterJet };
  };
  it('gas and fire blast the monsters around the end of the jet when it runs out', () => {
    const { near, stats } = fireGas(['botijao', 'brasa']);
    expect(stats.syn).toContain('vazamento');
    expect(near.hp).toBeLessThan(50);
  });
  it('gas and a spark do too', () => {
    const { near, stats } = fireGas(['botijao', 'taser']);
    expect(stats.syn).toContain('faiscaNoGas');
    expect(near.hp).toBeLessThan(50);
  });
  it('plain gas does not blast, and the monster off the line is spared', () => {
    const { near, stats } = fireGas(['botijao']);
    expect(stats.syn).toEqual([]);
    expect(near.hp).toBe(50);
  });
  it('the blast comes at the end, not at the start', () => {
    const stats = withItems(['botijao', 'brasa'], { damage: 2 });
    const room = quiet(stats);
    const near = still(room, ROOM_W - TILE - 8, ROOM_H / 2 + 14);
    for (let i = 0; i < CHARGE_TICKS; i++) step(room, east, stats);
    step(room, idle, stats);
    for (let i = 0; i < GAS_TICKS - 8; i++) step(room, idle, stats);
    expect(near.hp).toBe(50);
  });
});

describe('blasts shove', () => {
  it('a blast pushes monsters away from its centre when the build has knock', () => {
    const run = (knock: number) => {
      const stats = withItems(['bomba'], { knock });
      const room = quiet(stats);
      const target = still(room, room.player.x + 40, room.player.y - 4);
      const x0 = target.x;
      step(room, east, stats);
      for (let i = 0; i < 40; i++) step(room, idle, stats);
      return target.x - x0;
    };
    expect(run(3)).toBeGreaterThan(run(0) + 1);
  });
});

describe('kill chains', () => {
  it('a monster killed by another one\'s blast also sets off kill effects', () => {
    const stats = withItems(['rojao', 'bolo'], { damage: 3, fireDelay: 100 });
    const room = quiet(stats);
    still(room, room.player.x + 40, room.player.y, 1);
    still(room, room.player.x + 44, room.player.y + 4, 1);
    still(room, room.player.x + 48, room.player.y - 4, 1);
    step(room, east, stats);
    for (let i = 0; i < 40; i++) step(room, idle, stats);
    expect(room.enemies).toHaveLength(0);
    expect(room.player.kills).toBe(3);
    expect(KILL_HEAL_EVERY).toBeGreaterThan(3);
  });
});

describe('the sound wave', () => {
  it('shoves harder with knock', () => {
    const run = (knock: number) => {
      const stats = withItems(['caixaSom'], { knock, fireDelay: 300 });
      const room = quiet(stats);
      const target = still(room, room.player.x + 40, room.player.y);
      const x0 = target.x;
      step(room, east, stats);
      for (let i = 0; i < 40; i++) step(room, idle, stats);
      return target.x - x0;
    };
    expect(run(2)).toBeGreaterThan(run(0) + 0.5);
  });
  it('does not turn toward monsters', () => {
    const stats = withItems(['caixaSom', 'teleguiado']);
    const room = quiet(stats);
    step(room, east, stats);
    expect(room.bullets[0].kind).toBe('onda');
    expect(room.bullets[0].homing).toBeUndefined();
  });
});

describe('luck and kill coins', () => {
  it('luck makes kills drop more coins', () => {
    const run = (luck: number) => {
      const stats = withItems(['piniata'], { luck, damage: 5, fireDelay: 4 });
      const room = quiet(stats);
      let coins = 0;
      for (let i = 0; i < 1500; i++) {
        if (room.enemies.length === 0) still(room, room.player.x + 40, room.player.y, 1);
        step(room, east, stats);
        coins += room.pickups.filter((p) => p.kind === 'coin').length;
        room.pickups = [];
      }
      return coins;
    };
    expect(run(4)).toBeGreaterThan(run(0) * 1.3);
  });
});

describe('synergies whose text once promised more than they did', () => {
  const applied = (id: string): Stats => {
    const stats = { ...DEFAULT_STATS };
    SYNERGIES.find((x) => x.id === id)!.apply!(stats);
    return stats;
  };
  it('Saúde de Ferro: more time invulnerable after a hit', () => {
    expect(applied('saudeDeFerro').iframes).toBe(DEFAULT_STATS.iframes + 6);
  });
  it('Mira Longa: more range', () => {
    expect(applied('miraLonga').range).toBe(DEFAULT_STATS.range + 20);
  });
  it('Mente Zen and Combustível: the 10% they say, always', () => {
    for (const id of ['menteZen', 'combustivel']) {
      expect(applied(id).damage, id).toBeCloseTo(DEFAULT_STATS.damage * 1.1, 6);
      expect(SYNERGIES.find((x) => x.id === id)!.text, id).toContain('10%');
    }
  });
});
