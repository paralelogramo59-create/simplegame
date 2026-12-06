import { describe, it, expect } from 'vitest';
import {
  clearedRooms, createFloor, stepFloor, enterRoom, freeSpot, isBoss, computeStats, DEFAULT_STATS, DOOR_POINT, OPPOSITE, ENTER_GRACE,
  type Dir, type FloorState, type Input, type ItemId,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const PUSH: Record<Dir, Input> = {
  up: { ...idle, moveY: -1 }, down: { ...idle, moveY: 1 },
  left: { ...idle, moveX: -1 }, right: { ...idle, moveX: 1 },
};

/** Stands at a door of the current room and pushes into it until the room changes (or `ticks` pass). */
const walkThrough = (f: FloorState, dir: Dir, ticks = 6) => {
  const from = f.roomId;
  f.room.player.x = DOOR_POINT[dir].x;
  f.room.player.y = DOOR_POINT[dir].y;
  for (let i = 0; i < ticks && f.roomId === from; i++) stepFloor(f, PUSH[dir]);
};

/** A door of the start room that leads to a room with enemies. */
const doorToFight = (f: FloorState): [Dir, number] => {
  const start = f.layout.rooms[f.layout.startId];
  const found = (Object.entries(start.doors) as [Dir, number][])
    .find(([, id]) => f.layout.rooms[id].kind === 'normal');
  if (!found) throw new Error('test seed has no normal room next to the start');
  return found;
};

describe('createFloor', () => {
  it('starts in the start room, at the centre, with full health', () => {
    const f = createFloor(5);
    expect(f.roomId).toBe(f.layout.startId);
    expect(f.room.player).toMatchObject({ x: 120, y: 72, hp: 6 });
    expect(f.visited[f.layout.startId]).toBe(true);
    expect(f.cleared[f.layout.startId]).toBe(true);
    expect(f.room.enemies).toHaveLength(0);
    expect(f.items).toEqual([]);
  });
});

describe('doors', () => {
  it('lead to the neighbour and place the player at its opposite door', () => {
    const f = createFloor(5);
    const [dir, next] = doorToFight(f);
    walkThrough(f, dir);
    expect(f.roomId).toBe(next);
    expect(f.visited[next]).toBe(true);
    const p = f.room.player;
    expect([p.x, p.y]).toEqual([DOOR_POINT[OPPOSITE[dir]].x, DOOR_POINT[OPPOSITE[dir]].y]);
  });

  it('spawn the room enemies, lock behind the player and hold them for the grace period', () => {
    const f = createFloor(5);
    const [dir, next] = doorToFight(f);
    walkThrough(f, dir, 3);
    expect(f.roomId).toBe(next);
    expect(f.room.enemies).toHaveLength(f.layout.rooms[next].spawns.length);
    expect(f.room.grace).toBe(ENTER_GRACE);
    const p = f.room.player;
    f.room.enemies[0].x = p.x;
    f.room.enemies[0].y = p.y;
    for (let i = 0; i < ENTER_GRACE; i++) stepFloor(f, PUSH[OPPOSITE[dir]]);
    expect(f.room.player.hp).toBe(6);
    expect(f.roomId).toBe(next);
  });

  it('need the player to walk into them, not just stand in the doorway', () => {
    const f = createFloor(5);
    const [dir, next] = doorToFight(f);
    walkThrough(f, dir, 3);
    f.room.player.invuln = 100000;
    for (let i = 0; i < 10; i++) stepFloor(f, PUSH[OPPOSITE[dir]]);
    expect(f.roomId).toBe(next);
    f.room.enemies = [];
    for (let i = 0; i < 5; i++) stepFloor(f, idle);
    expect(f.roomId).toBe(next);
    stepFloor(f, PUSH[OPPOSITE[dir]]);
    expect(f.roomId).toBe(f.layout.startId);
  });

  it('open again once the room is cleared, and the room stays cleared', () => {
    const f = createFloor(5);
    const [dir, next] = doorToFight(f);
    walkThrough(f, dir, 3);
    f.room.enemies = [];
    stepFloor(f, idle);
    expect(f.cleared[next]).toBe(true);
    walkThrough(f, OPPOSITE[dir]);
    expect(f.roomId).toBe(f.layout.startId);
    walkThrough(f, dir);
    expect(f.roomId).toBe(next);
    expect(f.room.enemies).toHaveLength(0);
    expect(f.room.cleared).toBe(true);
  });
});

describe('pickups', () => {
  const at = (f: FloorState, kind: 'item' | 'heart' | 'exit', item?: ItemId) =>
    f.room.pickups.push({ id: 900 + f.room.pickups.length, kind, item, x: f.room.player.x, y: f.room.player.y });

  it('puts two item choices in the item room', () => {
    const f = createFloor(5);
    enterRoom(f, f.layout.itemRoomId, null);
    expect(f.room.pickups.map((p) => [p.kind, p.item, p.x, p.y, p.choice])).toEqual([
      ['item', f.layout.items[0], 80, 40, 1],
      ['item', f.layout.items[1], 160, 40, 1],
    ]);
  });

  it('walking from any door straight to the far choice takes that one, not the near one', () => {
    for (const from of ['left', 'right', 'up', 'down'] as Dir[]) {
      const f = createFloor(5);
      enterRoom(f, f.layout.itemRoomId, from);
      const start = DOOR_POINT[from];
      const dist = (p: { x: number; y: number }) => Math.hypot(p.x - start.x, p.y - start.y);
      const far = f.room.pickups.filter((p) => p.kind === 'item').sort((a, b) => dist(b) - dist(a))[0];
      for (let t = 0; t < 150 && f.items.length === 0; t++) {
        const p = f.room.player;
        const dx = far.x - p.x, dy = far.y - p.y, d = Math.hypot(dx, dy) || 1;
        stepFloor(f, { moveX: dx / d, moveY: dy / d, aimX: 0, aimY: 0 });
      }
      expect(f.items, from).toEqual([far.item]);
    }
  });

  it('taking one choice adds it, recomputes stats and removes the other for good', () => {
    const f = createFloor(5);
    enterRoom(f, f.layout.itemRoomId, null);
    f.room.player.x = 160;
    f.room.player.y = 40;
    stepFloor(f, idle);
    expect(f.items).toEqual([f.layout.items[1]]);
    expect(f.stats).toEqual(computeStats(DEFAULT_STATS, f.items));
    expect(f.room.pickups.filter((p) => p.kind === 'item')).toEqual([]);
    enterRoom(f, f.layout.startId, null);
    enterRoom(f, f.layout.itemRoomId, null);
    expect(f.room.pickups.filter((p) => p.kind === 'item')).toEqual([]);
  });

  it('a max-health item at full health heals by the added amount', () => {
    const f = createFloor(5);
    at(f, 'item', 'coracao');
    stepFloor(f, idle);
    expect(f.stats.maxHp).toBe(8);
    expect(f.room.player.hp).toBe(8);
  });

  it('a heart at full health stays on the floor', () => {
    const f = createFloor(5);
    at(f, 'heart');
    stepFloor(f, idle);
    expect(f.room.player.hp).toBe(6);
    expect(f.room.pickups).toHaveLength(1);
  });

  it('a heart heals two half-hearts when hurt', () => {
    const f = createFloor(5);
    f.room.player.hp = 3;
    at(f, 'heart');
    stepFloor(f, idle);
    expect(f.room.player.hp).toBe(5);
    expect(f.room.pickups).toHaveLength(0);
  });

  it('an untaken item is still there after leaving and coming back', () => {
    const f = createFloor(5);
    f.room.player.x = 30;
    enterRoom(f, f.layout.itemRoomId, null);
    stepFloor(f, idle);
    enterRoom(f, f.layout.startId, null);
    enterRoom(f, f.layout.itemRoomId, null);
    expect(f.room.pickups.map((p) => [p.kind, p.item])).toEqual([['item', f.layout.items[0]], ['item', f.layout.items[1]]]);
  });

  it('beating the boss drops its item and the exit', () => {
    const f = createFloor(5);
    enterRoom(f, f.layout.bossId, null);
    expect(f.room.enemies.map((e) => isBoss(e.kind))).toEqual([true]);
    f.room.enemies = [];
    stepFloor(f, idle);
    const kinds = f.room.pickups.map((p) => [p.kind, p.item, p.x, p.y]);
    expect(kinds).toEqual([['item', f.layout.items[2], 120, 60], ['exit', undefined, 120, 96]]);
  });

  it('the exit waits until the boss item is taken', () => {
    const f = createFloor(5);
    enterRoom(f, f.layout.bossId, null);
    f.room.player.x = 120;
    f.room.player.y = 96;
    f.room.enemies = [];
    stepFloor(f, idle);
    expect(f.finished).toBe(false);
    expect(f.room.pickups.filter((p) => p.kind === 'item')).toHaveLength(1);
    f.room.player.y = 60;
    stepFloor(f, idle);
    expect(f.items).toEqual([f.layout.items[2]]);
    f.room.player.y = 96;
    stepFloor(f, idle);
    expect(f.finished).toBe(true);
  });

  it('normal rooms sometimes drop a heart at the centre when cleared', () => {
    let drops = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const f = createFloor(seed);
      const normal = f.layout.rooms.find((r) => r.kind === 'normal')!;
      f.room.player.x = 30;
      enterRoom(f, normal.id, null);
      f.room.enemies = [];
      stepFloor(f, idle);
      const hearts = f.room.pickups.filter((p) => p.kind === 'heart');
      expect(hearts.length).toBeLessThanOrEqual(1);
      const spot = freeSpot(f.room.blocks, 120, 72);
      hearts.forEach((h) => expect([h.x, h.y]).toEqual([spot.x, spot.y]));
      drops += hearts.length;
    }
    expect(drops).toBeGreaterThan(0);
    expect(drops).toBeLessThan(30);
  });

  it('a dead player does not move', () => {
    const f = createFloor(5);
    f.room.player.hp = 0;
    const tick = f.room.tick;
    stepFloor(f, { ...idle, moveX: 1 });
    expect(f.room.player.x).toBe(120);
    expect(f.room.tick).toBe(tick + 1);
  });
});

describe('edge cases', () => {
  it('collects nothing on the tick the player dies', () => {
    const f = createFloor(5);
    f.room.player.hp = 1;
    f.room.player.invuln = 0;
    f.room.pickups.push({ id: 950, kind: 'heart', x: f.room.player.x, y: f.room.player.y });
    f.room.enemyBullets.push({ id: 951, x: f.room.player.x + 4, y: f.room.player.y, vx: 0, vy: 0, ttl: 5, radius: 3, damage: 1, pierce: 0, hits: [] });
    f.room.player.hp = 1;
    stepFloor(f, idle);
    expect(f.room.player.hp).toBe(0);
    expect(f.room.pickups).toHaveLength(1);
  });

  it('clearedRooms leaves the challenge room out', () => {
    const f = createFloor(5);
    const before = clearedRooms(f);
    enterRoom(f, f.layout.challengeId, null);
    expect(f.cleared[f.layout.challengeId]).toBe(true);
    expect(clearedRooms(f)).toBe(before);
    expect(f.cleared.filter(Boolean).length).toBe(before + 1);
  });

  it('stepping on the button switches the traps off and drops the 4th item by the chest', () => {
    const f = createFloor(5);
    const id = f.layout.challengeId;
    enterRoom(f, id, null);
    const button = f.room.blocks.find((b) => b.kind === 'button')!;
    const chest = f.room.blocks.find((b) => b.kind === 'chest')!;
    f.room.player.x = button.col * 16 + 8;
    f.room.player.y = button.row * 16 + 8;
    stepFloor(f, idle);
    expect(f.solved[id]).toBe(true);
    expect(f.room.trapsOff).toBe(true);
    const spot = freeSpot(f.room.blocks, chest.col * 16 + 8, chest.row * 16 + 8);
    expect(f.room.pickups.map(({ kind, item, x, y }) => ({ kind, item, x, y }))).toEqual([{ kind: 'item', item: f.layout.items[3], x: spot.x, y: spot.y }]);
  });

  it('the reward waits a moment before it can be taken, even standing on it', () => {
    const f = createFloor(5);
    enterRoom(f, f.layout.challengeId, null);
    const button = f.room.blocks.find((b) => b.kind === 'button')!;
    f.room.player.x = button.col * 16 + 8;
    f.room.player.y = button.row * 16 + 8;
    stepFloor(f, idle);
    const reward = f.room.pickups[0];
    f.room.player.x = reward.x;
    f.room.player.y = reward.y;
    for (let i = 0; i < 10; i++) stepFloor(f, idle);
    expect(f.items).toEqual([]);
    for (let i = 0; i < 30; i++) stepFloor(f, idle);
    expect(f.items).toEqual([f.layout.items[3]]);
  });

  it('the room stays solved and gives nothing more after leaving and coming back', () => {
    const f = createFloor(5);
    const id = f.layout.challengeId;
    enterRoom(f, id, null);
    const button = f.room.blocks.find((b) => b.kind === 'button')!;
    f.room.player.x = button.col * 16 + 8;
    f.room.player.y = button.row * 16 + 8;
    stepFloor(f, idle);
    const reward = f.room.pickups[0];
    f.room.player.x = reward.x;
    f.room.player.y = reward.y;
    for (let i = 0; i < 30; i++) stepFloor(f, idle);
    expect(f.items).toEqual([f.layout.items[3]]);
    enterRoom(f, f.layout.startId, null);
    enterRoom(f, id, null);
    expect(f.room.trapsOff).toBe(true);
    f.room.player.x = button.col * 16 + 8;
    f.room.player.y = button.row * 16 + 8;
    stepFloor(f, idle);
    expect(f.room.pickups).toEqual([]);
    expect(f.items).toEqual([f.layout.items[3]]);
  });

  it('a broken crate stays broken after leaving and coming back', () => {
    const f = createFloor(5);
    const normal = f.layout.rooms.find((r) => r.kind === 'normal')!;
    f.blocks[normal.id] = [{ col: 9, row: 4, kind: 'crate', hp: 3 }];
    f.room.player.x = 120;
    f.room.player.y = 72;
    enterRoom(f, normal.id, null);
    f.room.enemies = [];
    for (let i = 0; i < 45; i++) stepFloor(f, { ...idle, aimX: 1 });
    expect(f.room.blocks[0].kind).toBe('debris');
    enterRoom(f, f.layout.startId, null);
    enterRoom(f, normal.id, null);
    expect(f.room.blocks).toEqual([{ col: 9, row: 4, kind: 'debris' }]);
  });

  it('a room cleared with its centre blocked drops the heart on a free tile', () => {
    let drops = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const f = createFloor(seed);
      const normal = f.layout.rooms.find((r) => r.kind === 'normal')!;
      f.blocks[normal.id] = [{ col: 7, row: 4, kind: 'rock' }];
      f.room.player.x = 30;
      enterRoom(f, normal.id, null);
      f.room.enemies = [];
      stepFloor(f, idle);
      for (const h of f.room.pickups.filter((p) => p.kind === 'heart')) {
        expect([h.x, h.y]).toEqual([120, 56]);
        drops++;
      }
    }
    expect(drops).toBeGreaterThan(0);
  });

  it('clears enemy bullets in flight when the room is cleared', () => {
    const f = createFloor(5);
    enterRoom(f, f.layout.bossId, null);
    f.room.enemyBullets.push({ id: 952, x: 40, y: 40, vx: 10, vy: 0, ttl: 60, radius: 3, damage: 1, pierce: 0, hits: [] });
    f.room.enemies = [];
    stepFloor(f, idle);
    expect(f.room.enemyBullets).toHaveLength(0);
  });
});

/** The first seed whose floor has the extra room asked for. */
function floorWith(field: 'shopId' | 'secretId' | 'sacrificeId'): { f: FloorState; id: number } {
  for (let seed = 1; seed < 300; seed++) {
    const f = createFloor(seed);
    const id = f.layout[field];
    if (id !== undefined) return { f, id };
  }
  throw new Error('no seed with ' + field);
}
const touch = (f: FloorState, x: number, y: number) => {
  f.room.player.x = x;
  f.room.player.y = y;
  stepFloor(f, idle);
};

describe('coins and the shop', () => {
  it('a cleared normal room sometimes drops a coin, and a coin is picked up by touch', () => {
    let dropped = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const f = createFloor(seed);
      const [dir] = doorToFight(f);
      walkThrough(f, dir);
      f.room.enemies = [];
      stepFloor(f, idle);
      const coin = f.room.pickups.find((p) => p.kind === 'coin');
      if (!coin) continue;
      dropped++;
      touch(f, coin.x, coin.y);
      expect(f.coins).toBeGreaterThanOrEqual(1);
      expect(f.room.pickups.some((p) => p.kind === 'coin' && p.x === coin.x && p.y === coin.y)).toBe(false);
    }
    expect(dropped).toBeGreaterThan(10);
  });

  it('sells two items and a heart; with too few coins nothing is taken, with enough the price is paid', () => {
    const { f, id } = floorWith('shopId');
    enterRoom(f, id, null);
    const [a, b, heart] = f.room.pickups;
    expect([a.price, b.price, heart.price, a.pay]).toEqual([3, 3, 2, 'coin']);
    touch(f, a.x, a.y);
    expect(f.items).toEqual([]);
    expect(f.coins).toBe(0);
    f.coins = 4;
    touch(f, a.x, a.y);
    expect(f.items).toEqual([a.item]);
    expect(f.coins).toBe(1);
    // The other item is still for sale, and a heart is not bought at full health.
    expect(f.room.pickups.map((p) => p.id)).toContain(b.id);
    f.coins = 5;
    touch(f, heart.x, heart.y);
    expect(f.coins).toBe(5);
    f.room.player.hp = 2;
    touch(f, heart.x, heart.y);
    expect(f.coins).toBe(3);
    expect(f.room.player.hp).toBeGreaterThan(2);
  });
});

describe('the sacrifice room', () => {
  it('trades a heart of health for a rare item, and never kills the player', () => {
    const { f, id } = floorWith('sacrificeId');
    enterRoom(f, id, null);
    const [offer] = f.room.pickups;
    expect(offer.pay).toBe('hp');
    f.room.player.hp = 2;
    touch(f, offer.x, offer.y);
    expect(f.items).toEqual([]);
    expect(f.room.player.hp).toBe(2);
    f.room.player.hp = 6;
    touch(f, offer.x, offer.y);
    expect(f.items).toEqual([offer.item]);
    expect(f.room.player.hp).toBe(4 + (computeStats(DEFAULT_STATS, f.items).maxHp - DEFAULT_STATS.maxHp));
  });
});

describe('the secret room', () => {
  it('has a free item and heart, and its door is closed by a cracked block that shots break', () => {
    const { f, id } = floorWith('secretId');
    enterRoom(f, id, null);
    expect(f.room.pickups.map((p) => [p.kind, p.price])).toEqual([['item', undefined], ['heart', undefined]]);
    const parentId = Object.values(f.layout.rooms[id].doors)[0]!;
    enterRoom(f, parentId, null);
    const crack = f.room.blocks.find((b) => b.kind === 'crack')!;
    expect(crack).toBeDefined();
    for (let i = 0; i < 20 && crack.kind === 'crack'; i++) {
      f.room.bullets.push({ id: 5000 + i, x: crack.col * 16 + 8, y: crack.row * 16 + 8, vx: 0, vy: 0, ttl: 5, radius: 2, damage: 1, pierce: 0, hits: [] });
      stepFloor(f, idle);
    }
    expect(crack.kind).toBe('debris');
  });
});

describe('the cracked block against every kind of shot', () => {
  for (const shot of ['bullet', 'laser', 'raio', 'botijao', 'lencol'] as const) {
    it(`breaks under a ${shot} shot`, () => {
      const { f, id } = floorWith('secretId');
      const parentId = Object.values(f.layout.rooms[id].doors)[0]!;
      enterRoom(f, parentId, null);
      f.room.enemies = [];
      f.stats = { ...f.stats, shot };
      const crack = f.room.blocks.find((b) => b.kind === 'crack')!;
      // Stand two tiles from the crack, on its row or column, and fire at it.
      const cx = crack.col * 16 + 8, cy = crack.row * 16 + 8;
      const ax = crack.col === 1 ? 1 : crack.col === 13 ? -1 : 0, ay = crack.row === 1 ? 1 : crack.row === 7 ? -1 : 0;
      f.room.player.x = cx + ax * 48;
      f.room.player.y = cy + ay * 48;
      const aim = { moveX: 0, moveY: 0, aimX: -ax, aimY: -ay };
      for (let i = 0; i < 600 && crack.kind === 'crack'; i++) stepFloor(f, shot === 'botijao' ? { ...aim, aimX: i % 40 < 32 ? -ax : 0, aimY: i % 40 < 32 ? -ay : 0 } : aim);
      expect(crack.kind).toBe('debris');
    });
  }
});

describe('cracked block damage is exact', () => {
  it('a ghost shot chips it once, and a beam that ends beside it does nothing', () => {
    const { f, id } = floorWith('secretId');
    enterRoom(f, Object.values(f.layout.rooms[id].doors)[0]!, null);
    f.room.enemies = [];
    const crack = f.room.blocks.find((b) => b.kind === 'crack')!;
    const cx = crack.col * 16 + 8, cy = crack.row * 16 + 8;
    const ax = crack.col === 1 ? 1 : crack.col === 13 ? -1 : 0, ay = crack.row === 1 ? 1 : crack.row === 7 ? -1 : 0;
    f.stats = { ...f.stats, shot: 'lencol' };
    f.room.player.x = cx + ax * 48;
    f.room.player.y = cy + ay * 48;
    stepFloor(f, { moveX: 0, moveY: 0, aimX: -ax, aimY: -ay });
    for (let i = 0; i < 40; i++) stepFloor(f, idle);
    expect(crack.hp).toBe(7);
    // A laser along the neighbouring row/column ends on the wall, not on the crack.
    f.stats = { ...f.stats, shot: 'laser' };
    f.room.player.x = cx + ax * 48 + (ax === 0 ? 24 : 0);
    f.room.player.y = cy + ay * 48 + (ay === 0 ? 24 : 0);
    f.room.player.fireCooldown = 0;
    stepFloor(f, { moveX: 0, moveY: 0, aimX: -ax, aimY: -ay });
    expect(crack.hp).toBe(7);
  });
});
