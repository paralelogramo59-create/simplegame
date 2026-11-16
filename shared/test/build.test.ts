import { describe, it, expect } from 'vitest';
import { reachableItems, validateBuild, duelHp, generateFloor, ITEMS, type ItemId } from '../src/index';

const SEED = 77;
const [first, second] = reachableItems(SEED);
const unreachable = (Object.keys(ITEMS) as ItemId[]).find((id) => id !== first && id !== second)!;

describe('reachableItems', () => {
  it('is the item-room item and the boss item of that floor', () => {
    expect(reachableItems(SEED)).toEqual(generateFloor(SEED).items.slice(0, 2));
  });
});

describe('validateBuild', () => {
  it('keeps the reachable items in pickup order', () => {
    expect(validateBuild(SEED, [second, first])).toEqual([second, first]);
    expect(validateBuild(SEED, [first])).toEqual([first]);
  });
  it('drops unreachable, unknown, duplicate and non-string entries', () => {
    expect(validateBuild(SEED, [unreachable, 'espada-lendaria', first, first, 42, null, { id: second }])).toEqual([first]);
  });
  it('treats anything that is not an array as no items', () => {
    expect(validateBuild(SEED, 'cafe')).toEqual([]);
    expect(validateBuild(SEED, undefined)).toEqual([]);
    expect(validateBuild(SEED, { 0: first, length: 1 })).toEqual([]);
  });
  it('never keeps more than the two reachable items', () => {
    expect(validateBuild(SEED, [first, second, first, second, unreachable])).toHaveLength(2);
  });
});

describe('duelHp', () => {
  it('is full health unless the player died on the floor', () => {
    expect(duelHp(6, false)).toBe(6);
    expect(duelHp(6, true)).toBe(3);
    expect(duelHp(8, true)).toBe(4);
    expect(duelHp(7, true)).toBe(4);
    expect(duelHp(2, true)).toBe(2);
  });
});
