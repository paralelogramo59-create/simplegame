import { describe, it, expect } from 'vitest';
import { MAX_EXTRA_ITEMS, reachableItems, validateBuild, duelHp, generateFloor, ITEMS, type ItemId } from '../src/index';

const SEED = 77;
const [choiceA, choiceB, bossItem, challengeItem, ...extras] = reachableItems(SEED);
const unreachable = (Object.keys(ITEMS) as ItemId[]).find((id) => ![choiceA, choiceB, bossItem, challengeItem, ...extras].includes(id))!;

describe('reachableItems', () => {
  it('is the two item-room choices, the boss item and the challenge room item, then one for each extra room the floor has', () => {
    expect(reachableItems(SEED).slice(0, 4)).toEqual(generateFloor(SEED).items.slice(0, 4));
    for (let seed = 1; seed <= 100; seed++) {
      const f = generateFloor(seed);
      const n = 4 + (f.secretId !== undefined ? 1 : 0) + (f.shopId !== undefined ? 2 : 0) + (f.sacrificeId !== undefined ? 1 : 0);
      expect(reachableItems(seed), `seed ${seed}`).toHaveLength(n);
    }
  });
  it('keeps the items of the extra rooms when the build took them', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const [a, , boss, , ...ex] = reachableItems(seed);
      expect(validateBuild(seed, [a, boss, ...ex])).toEqual([a, boss, ...ex.slice(0, MAX_EXTRA_ITEMS)]);
    }
  });
});

describe('validateBuild', () => {
  it('keeps one choice and the boss item, in pickup order', () => {
    expect(validateBuild(SEED, [bossItem, choiceB])).toEqual([bossItem, choiceB]);
    expect(validateBuild(SEED, [choiceA])).toEqual([choiceA]);
  });
  it('keeps only the first of the two choices', () => {
    expect(validateBuild(SEED, [choiceA, choiceB, bossItem])).toEqual([choiceA, bossItem]);
    expect(validateBuild(SEED, [choiceB, choiceA])).toEqual([choiceB]);
  });
  it('drops unreachable, unknown, duplicate and non-string entries', () => {
    expect(validateBuild(SEED, [unreachable, 'espada-lendaria', choiceA, choiceA, 42, null, { id: bossItem }])).toEqual([choiceA]);
  });
  it('treats anything that is not an array as no items', () => {
    expect(validateBuild(SEED, 'cafe')).toEqual([]);
    expect(validateBuild(SEED, undefined)).toEqual([]);
    expect(validateBuild(SEED, { 0: choiceA, length: 1 })).toEqual([]);
  });
  it('keeps the challenge item once, with one choice and the boss item', () => {
    expect(validateBuild(SEED, [challengeItem, choiceB, challengeItem, bossItem])).toEqual([challengeItem, choiceB, bossItem]);
  });
  it('never keeps more items than the floor offers (one of the two choices plus every other one)', () => {
    expect(validateBuild(SEED, [choiceA, choiceB, bossItem, challengeItem, ...extras, choiceA, bossItem, challengeItem, unreachable])).toHaveLength(3 + extras.length);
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

describe('extra-room items in a build', () => {
  it('keeps at most MAX_EXTRA_ITEMS of them', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const [a, , boss, chest, ...ex] = reachableItems(seed);
      const kept = validateBuild(seed, [a, boss, chest, ...ex]);
      expect(kept.filter((i) => ex.includes(i)).length, `seed ${seed}`).toBe(Math.min(ex.length, MAX_EXTRA_ITEMS));
    }
  });
});
