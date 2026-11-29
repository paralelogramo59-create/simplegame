import { describe, it, expect } from 'vitest';
import { computeStats, floorItemPool, ITEMS, STAT_CAPS, DEFAULT_STATS, type ItemId, type Stats } from '../src/index';

describe('computeStats', () => {
  it('returns the base stats with no items', () => {
    expect(computeStats(DEFAULT_STATS, [])).toEqual(DEFAULT_STATS);
  });
  it('applies adds', () => {
    expect(computeStats(DEFAULT_STATS, ['bota']).speed).toBe(85);
  });
  it('applies items in pickup order', () => {
    expect(computeStats(DEFAULT_STATS, ['pimenta', 'bigorna']).damage).toBeCloseTo(2.4);
    expect(computeStats(DEFAULT_STATS, ['bigorna', 'pimenta']).damage).toBeCloseTo(2.1);
  });
  it('clamps to caps', () => {
    expect(computeStats(DEFAULT_STATS, ['cafe', 'cafe', 'cafe', 'cafe']).fireDelay).toBe(4);
    expect(computeStats(DEFAULT_STATS, ['agulha', 'agulha']).pierce).toBe(1);
  });
  it('keeps the base stats untouched', () => {
    computeStats(DEFAULT_STATS, ['bota', 'cafe']);
    expect(DEFAULT_STATS.speed).toBe(70);
    expect(DEFAULT_STATS.fireDelay).toBe(10);
  });
});

describe('ITEMS', () => {
  it('has eighteen items, each changing at least one stat, with a name and a text', () => {
    const ids = Object.keys(ITEMS) as ItemId[];
    expect(ids).toHaveLength(18);
    for (const id of ids) {
      const item = ITEMS[id];
      expect(item.id).toBe(id);
      expect(item.name.length).toBeGreaterThan(2);
      expect(item.text.length).toBeGreaterThan(5);
      expect(computeStats(DEFAULT_STATS, [id])).not.toEqual(DEFAULT_STATS);
    }
  });
  it('has a cap for every stat that contains the default value', () => {
    for (const key of Object.keys(DEFAULT_STATS) as (keyof Stats)[]) {
      const [min, max] = STAT_CAPS[key];
      expect(DEFAULT_STATS[key]).toBeGreaterThanOrEqual(min);
      expect(DEFAULT_STATS[key]).toBeLessThanOrEqual(max);
    }
  });
});

describe('floorItemPool', () => {
  it('is a seeded permutation of all ten items', () => {
    expect(floorItemPool(3)).toEqual(floorItemPool(3));
    expect([...floorItemPool(3)].sort()).toEqual(Object.keys(ITEMS).sort());
    expect(floorItemPool(3)).not.toEqual(floorItemPool(4));
  });
});
