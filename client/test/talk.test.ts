import { describe, it, expect } from 'vitest';
import * as talk from '../src/talk';

describe('what the shopkeeper and the clerk say', () => {
  const lists = { KEEPER_IDLE: talk.KEEPER_IDLE, KEEPER_BROKE: talk.KEEPER_BROKE, KEEPER_THANKS: talk.KEEPER_THANKS, IMP_IDLE: talk.IMP_IDLE, IMP_NEAR: talk.IMP_NEAR, IMP_DONE: talk.IMP_DONE };
  it('every line is short enough for a bubble and none repeats within its list', () => {
    for (const [name, lines] of Object.entries(lists)) {
      expect(lines.length, name).toBeGreaterThanOrEqual(2);
      for (const l of lines) {
        expect(l.length, `${name}: ${l}`).toBeLessThanOrEqual(34);
        expect(l.trim(), name).toBe(l);
      }
      expect(new Set(lines).size, name).toBe(lines.length);
    }
  });
  it('nextLine never gives the line it was told was the last one', () => {
    for (const last of talk.KEEPER_IDLE) {
      for (const r of [0, 0.2, 0.5, 0.99999]) expect(talk.nextLine(talk.KEEPER_IDLE, last, r)).not.toBe(last);
    }
    expect(talk.nextLine(['só uma'], 'só uma', 0.5)).toBe('só uma');
    expect(talk.nextLine(talk.IMP_IDLE, undefined, 0)).toBe(talk.IMP_IDLE[0]);
  });
});
