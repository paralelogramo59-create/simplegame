import { describe, it, expect } from 'vitest';
import { ACHIEVEMENTS, FAST_FLOOR_TICKS, earned, readUnlocked, unlock, type RunFacts } from '../src/achievements';

const facts = (over: Partial<RunFacts>): RunFacts => ({
  finished: true, rush: false, descent: false, level: 0, ticks: FAST_FLOOR_TICKS + 1, phase: 1, shopBought: 0, shopOffers: 0, sacrificed: false, kingNoHit: false, ...over,
});
const store = () => {
  const data: Record<string, string> = {};
  return { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } };
};

describe('earned', () => {
  it('a slow floor earns the first floor only; a fast one in the Biblioteca earns three', () => {
    expect(earned(facts({}))).toEqual(['andar']);
    expect(earned(facts({ ticks: 100, phase: 4 }))).toEqual(['andar', 'rapido', 'biblioteca']);
  });
  it('a floor that was not finished earns no floor achievement, but a sacrifice still counts', () => {
    expect(earned(facts({ finished: false, sacrificed: true }))).toEqual(['sacrificio']);
  });
  it('the shop needs every offer bought, and the sacrifice a rare item taken', () => {
    expect(earned(facts({ shopBought: 1, shopOffers: 2 }))).toEqual(['andar']);
    expect(earned(facts({ shopBought: 2, shopOffers: 2, sacrificed: true }))).toEqual(['andar', 'comprador', 'sacrificio']);
  });
  it('the last floor of a descent, finished, earns the descent on top of the floor', () => {
    expect(earned(facts({ descent: true }))).toEqual(['andar', 'descida']);
    expect(earned(facts({ descent: true, finished: false }))).toEqual([]);
  });
  it('a rush earns by its level, and the king without damage only with a clear', () => {
    expect(earned(facts({ rush: true }))).toEqual(['rush']);
    expect(earned(facts({ rush: true, level: 2, kingNoHit: true }))).toEqual(['rush', 'rushDificil', 'pesadelo', 'rei']);
    expect(earned(facts({ rush: true, finished: false, kingNoHit: true }))).toEqual([]);
  });
});

describe('unlock', () => {
  it('stores each achievement once and reports only the new ones', () => {
    const s = store();
    expect(unlock(s, ['andar', 'rush']).map((a) => a.id)).toEqual(['andar', 'rush']);
    expect(unlock(s, ['andar', 'rapido']).map((a) => a.id)).toEqual(['rapido']);
    expect([...readUnlocked(s)].sort()).toEqual(['andar', 'rapido', 'rush']);
  });
  it('ignores unknown ids and unusable storage', () => {
    expect(unlock(store(), ['nope'])).toEqual([]);
    expect(unlock(null, ['andar'])).toEqual([]);
    expect(readUnlocked(null).size).toBe(0);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
});
