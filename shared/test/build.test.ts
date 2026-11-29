import { describe, it, expect } from 'vitest';
import { reachableItems, validateBuild, duelHp, generateFloor, ITEMS, type ItemId } from '../src/index';

const SEED = 77;
const [choiceA, choiceB, bossItem] = reachableItems(SEED);
const unreachable = (Object.keys(ITEMS) as ItemId[]).find((id) => ![choiceA, choiceB, bossItem].includes(id))!;

describe('reachableItems', () => {
  it('is the two item-room choices and the boss item', () => {
    expect(reachableItems(SEED)).toEqual(generateFloor(SEED).items.slice(0, 3));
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
  it('never keeps more than two items', () => {
    expect(validateBuild(SEED, [choiceA, choiceB, bossItem, choiceA, bossItem, unreachable])).toHaveLength(2);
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
