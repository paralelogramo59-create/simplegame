import { describe, expect, it } from 'vitest';
import {
  ARMOR_MAX, DEFAULT_STATS, DESCENT_FLOORS, ITEMS, SACRIFICE_HP, carryOf, computeStats, createDescentFloor, stepFloor,
  type Carry, type FloorState, type Input, type ItemId,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const nothing: Carry = { items: [], hp: DEFAULT_STATS.maxHp, armor: 0, coins: 0, lost: 0, revived: false };

describe('a descent', () => {
  it('goes one phase deeper on each floor, each a floor of its own, the same way every time', () => {
    const floors = Array.from({ length: DESCENT_FLOORS }, (_, i) => createDescentFloor(77, i + 1));
    expect(floors.map((f) => f.layout.phase)).toEqual([1, 2, 3, 4]);
    expect(new Set(floors.map((f) => f.layout.seed)).size).toBe(DESCENT_FLOORS);
    const again = createDescentFloor(77, 3);
    expect(again.layout.items).toEqual(floors[2].layout.items);
    expect(again.layout.rooms.map((r) => r.kind)).toEqual(floors[2].layout.rooms.map((r) => r.kind));
    expect(createDescentFloor(78, 3).layout.seed).not.toBe(floors[2].layout.seed);
  });

  it('starts with nothing and full health', () => {
    const f = createDescentFloor(5, 1);
    expect(f.items).toEqual([]);
    expect(f.coins).toBe(0);
    expect(f.lost).toBe(0);
    expect(f.room.player.hp).toBe(DEFAULT_STATS.maxHp);
  });

  it('brings down the items with their stats and combinations, the coins and the armor', () => {
    const items: ItemId[] = ['laser', 'ricochete', 'coracao'];
    const f = createDescentFloor(5, 2, { ...nothing, items, coins: 7, armor: 3 });
    expect(f.items).toEqual(items);
    expect(f.coins).toBe(7);
    expect(f.room.player.armor).toBe(3);
    const expected = computeStats(DEFAULT_STATS, items);
    expect(f.stats.maxHp).toBe(expected.maxHp);
    expect(f.stats.syn).toEqual(expected.syn);
    expect(f.stats.syn).toContain('espelho');
  });

  it('gives back at least half the health, and never more than the most there is', () => {
    const hurt = createDescentFloor(5, 2, { ...nothing, hp: 1 });
    expect(hurt.room.player.hp).toBe(Math.ceil(DEFAULT_STATS.maxHp / 2));
    const fine = createDescentFloor(5, 2, { ...nothing, hp: DEFAULT_STATS.maxHp - 1 });
    expect(fine.room.player.hp).toBe(DEFAULT_STATS.maxHp - 1);
    const over = createDescentFloor(5, 2, { ...nothing, hp: 99 });
    expect(over.room.player.hp).toBe(DEFAULT_STATS.maxHp);
    // With a heart container lost, the most there is can be odd: half of it rounds up.
    const odd = createDescentFloor(5, 2, { ...nothing, hp: 1, lost: 1 });
    expect(odd.stats.maxHp).toBe(DEFAULT_STATS.maxHp - 1);
    expect(odd.room.player.hp).toBe(Math.ceil((DEFAULT_STATS.maxHp - 1) / 2));
  });

  it('never brings down more armor than a player can hold', () => {
    expect(createDescentFloor(5, 2, { ...nothing, armor: 99 }).room.player.armor).toBe(ARMOR_MAX);
    expect(createDescentFloor(5, 2, { ...nothing, armor: 0 }).room.player.armor ?? 0).toBe(0);
  });

  it('spends the one come-back from the dead for the whole descent, not once a floor', () => {
    const f = createDescentFloor(5, 1);
    expect(carryOf(f).revived).toBe(false);
    f.room.player.revived = true;
    const carry = carryOf(f);
    expect(carry.revived).toBe(true);
    expect(createDescentFloor(5, 2, carry).room.player.revived).toBe(true);
    expect(createDescentFloor(5, 2, { ...carry, revived: false }).room.player.revived).toBeFalsy();
  });

  it('never offers an item the player already holds, and keeps the rare ones in the rare slots', () => {
    // The player holds everything the floor would have offered.
    const offered = (f: FloorState) => f.layout.items.slice(0, 8);
    const held = offered(createDescentFloor(9, 2));
    const f = createDescentFloor(9, 2, { ...nothing, items: held });
    const now = offered(f);
    for (const id of now) expect(held, id).not.toContain(id);
    expect(new Set(now).size).toBe(8);
    now.forEach((id, slot) => expect(ITEMS[id].rare === true, `slot ${slot}`).toBe(slot === 2 || slot === 7));
  });

  it('a heart container paid on one floor stays paid on the floors below, even after a new item', () => {
    let seed = 1;
    while (createDescentFloor(seed, 1).layout.sacrificeId === undefined) seed++;
    const first = createDescentFloor(seed, 1);
    first.items.push(first.layout.items[7]);
    const carry = carryOf(first);
    expect(carry.lost).toBe(SACRIFICE_HP);
    const second = createDescentFloor(seed, 2, carry);
    const maxHp = (items: ItemId[]) => computeStats({ ...DEFAULT_STATS, maxHp: DEFAULT_STATS.maxHp - SACRIFICE_HP }, items).maxHp;
    expect(second.stats.maxHp).toBe(maxHp(carry.items));
    // Taking an item down there goes through the floor's own rules and must not give the container back.
    const p = second.room.player;
    second.room.pickups = [{ id: 1, kind: 'item', item: 'cafe', x: p.x, y: p.y }];
    stepFloor(second, idle);
    expect(second.items).toContain('cafe');
    expect(second.stats.maxHp).toBe(maxHp([...carry.items, 'cafe']));
    expect(carryOf(second).lost).toBe(SACRIFICE_HP);
  });

  it('makes a sound floor for any seed, floor and build a player can reach', () => {
    const all = Object.keys(ITEMS) as ItemId[];
    for (let seed = 1; seed <= 60; seed++) {
      // A build of up to twelve items, no more than six of them rare (a descent can hand out two rares a floor).
      const items: ItemId[] = [];
      for (let k = 0; items.length < 12 && k < 400; k++) {
        const id = all[(seed * 7919 + k * 104729) % all.length];
        if (!items.includes(id) && (!ITEMS[id].rare || items.filter((x) => ITEMS[x].rare).length < 6)) items.push(id);
      }
      const n = 1 + (seed % DESCENT_FLOORS);
      const f = createDescentFloor(seed, n, { ...nothing, items, hp: 1 + (seed % 6), armor: seed % 4, coins: seed % 9 });
      const offered = f.layout.items.slice(0, 8);
      expect(new Set(offered).size, `seed ${seed}`).toBe(8);
      for (const id of offered) expect(items, `seed ${seed}: ${id}`).not.toContain(id);
      expect(f.room.player.hp).toBeGreaterThan(0);
      expect(f.room.player.hp).toBeLessThanOrEqual(f.stats.maxHp);
      expect(f.layout.phase).toBe(n);
    }
  });

  it('what a floor hands down is what the next one gets', () => {
    const f = createDescentFloor(3, 1);
    f.items.push('pimenta', 'trevo');
    f.coins = 4;
    f.room.player.hp = 2;
    f.room.player.armor = 1;
    const carry = carryOf(f);
    expect(carry).toEqual({ items: ['pimenta', 'trevo'], hp: 2, armor: 1, coins: 4, lost: 0, revived: false });
    carry.items.push('cafe');
    expect(f.items).toEqual(['pimenta', 'trevo']);
  });
});
