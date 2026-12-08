import { describe, expect, it } from 'vitest';
import { DEFAULT_STATS, computeStats, type SimEvent } from '@simplegame/shared';
import { MAX_ICONS, STATUSES, STATUS_COLOR, STATUS_ICON, STATUS_TINT, calloutFor, orbitColor, statusTint, statusesOf } from '../src/status';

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

describe('statusTint', () => {
  it('tints by the most telling status and not at all without one', () => {
    expect(statusTint([])).toBeUndefined();
    expect(statusTint(['burn', 'wet'])).toBe(STATUS_TINT.burn);
  });
});

describe('the status pictures', () => {
  it('has a colour, a tint and a 7x7 picture for every status', () => {
    for (const status of STATUSES) {
      expect(STATUS_COLOR[status], status).toBeTypeOf('number');
      expect(STATUS_TINT[status], status).toBeTypeOf('number');
      const rows = STATUS_ICON[status];
      expect(rows, status).toHaveLength(7);
      for (const row of rows) expect(row, status).toMatch(/^[.ab]{7}$/);
      expect(rows.join('').replace(/\./g, '').length, status).toBeGreaterThan(8);
    }
  });

  it('hangs at most three icons, fewer than there are statuses', () => {
    expect(MAX_ICONS).toBeLessThan(STATUSES.length);
  });

  it('gives every status its own colour', () => {
    expect(new Set(STATUSES.map((s) => STATUS_COLOR[s])).size).toBe(STATUSES.length);
  });
});

describe('orbitColor', () => {
  it('glows white without an element and in the element\'s colour with one', () => {
    expect(orbitColor(DEFAULT_STATS)).toBe(0xdfe8ff);
    const fire = computeStats(DEFAULT_STATS, ['pimenta']);
    expect(fire.fire).toBeGreaterThan(0);
    expect(orbitColor(fire)).toBe(0xff8a3a);
  });
});

describe('calloutFor', () => {
  const react = (good: boolean): SimEvent => ({ t: 'react', name: 'Curto-Circuito', x: 10, y: 20, good });

  it('says a reaction\'s name in capitals, gold when it helps and red when it hurts', () => {
    const good = calloutFor(react(true))!;
    const bad = calloutFor(react(false))!;
    expect(good.text).toBe('CURTO-CIRCUITO');
    expect(good.sound).toBe('react');
    expect(bad.sound).toBe('fizzle');
    expect(good.color).not.toBe(bad.color);
  });

  it('says a trigger\'s name', () => {
    const proc = calloutFor({ t: 'proc', name: 'Nova!', x: 1, y: 2 })!;
    expect(proc.text).toBe('NOVA!');
  });

  it('counts a kill chain from two kills on and says nothing for a lone kill', () => {
    const kill: SimEvent = { t: 'kill', x: 5, y: 5 };
    expect(calloutFor(kill, 0)).toBeNull();
    expect(calloutFor(kill, 1)).toBeNull();
    expect(calloutFor(kill, 3)!.text).toBe('×3');
  });

  it('leaves the critical hit and the close call to their pictures', () => {
    expect(calloutFor({ t: 'crit', x: 1, y: 1 })).toBeNull();
    expect(calloutFor({ t: 'graze', x: 1, y: 1 })).toBeNull();
  });
});
