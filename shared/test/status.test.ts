import { describe, expect, it } from 'vitest';
import { STATUSES, statusMask, statusesOf, statusesOfMask } from '../src/combat';

describe('statusesOf', () => {
  it('lists nothing for a body with no statuses', () => {
    expect(statusesOf(undefined)).toEqual([]);
    expect(statusesOf({})).toEqual([]);
    expect(statusesOf({ burn: 0, wet: 0 })).toEqual([]);
  });

  it('lists the statuses that have ticks left, most telling first', () => {
    expect(statusesOf({ wet: 30, burn: 10, frozen: 5, poison: 40 })).toEqual(['frozen', 'burn', 'poison', 'wet']);
  });

  it('ignores the timers that are not statuses (reaction cooldown, orbit cooldown, stacks)', () => {
    expect(statusesOf({ react: 12, orb: 9, poisonN: 3, iceHits: 2, blaze: true })).toEqual([]);
  });
});

describe('statusMask', () => {
  it('is zero for no statuses and fits a 16-bit field with room to grow', () => {
    expect(statusMask(undefined)).toBe(0);
    expect(statusMask({ burn: 0 })).toBe(0);
    expect(STATUSES.length).toBeLessThanOrEqual(16);
  });

  it('gives each status its own bit, in the order of STATUSES', () => {
    STATUSES.forEach((status, i) => expect(statusMask({ [status]: 5 }), status).toBe(1 << i));
  });

  it('round-trips any set of statuses back to the same list', () => {
    for (let mask = 0; mask < 1 << STATUSES.length; mask++) {
      const fx = Object.fromEntries(statusesOfMask(mask).map((s) => [s, 1]));
      expect(statusMask(fx)).toBe(mask);
      expect(statusesOf(fx)).toEqual(statusesOfMask(mask));
    }
  });
});
