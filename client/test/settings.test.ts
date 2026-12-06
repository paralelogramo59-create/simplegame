import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS, nextIn, readSettings, saveSettings, withAutoAim, VOLUMES } from '../src/settings';

const store = (raw?: string) => {
  const data: Record<string, string> = raw === undefined ? {} : { 'simplegame.settings': raw };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } };
};

describe('settings', () => {
  it('start at the defaults, and fall back for anything unusable', () => {
    expect(readSettings(store())).toEqual(DEFAULT_SETTINGS);
    expect(readSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(readSettings(store('not json'))).toEqual(DEFAULT_SETTINGS);
    expect(readSettings(store('{"sfx":7,"music":"loud","stick":2,"autoAim":"yes"}'))).toEqual(DEFAULT_SETTINGS);
  });
  it('are saved and read back', () => {
    const s = store();
    saveSettings(s, { sfx: 0.5, music: 0, stick: 1.3, autoAim: true });
    expect(readSettings(s)).toEqual({ sfx: 0.5, music: 0, stick: 1.3, autoAim: true });
  });
  it('cycle through a list and wrap round', () => {
    expect(nextIn(VOLUMES, 0.75)).toBe(1);
    expect(nextIn(VOLUMES, 1)).toBe(0);
  });
});

describe('auto-aim', () => {
  const idle = { moveX: 1, moveY: 0, aimX: 0, aimY: 0 };
  const me = { x: 100, y: 100 };
  const near = { x: 100, y: 60 }, far = { x: 200, y: 100 };
  it('aims at the nearest target while a touch is down and the aim stick is idle', () => {
    const out = withAutoAim(idle, me, [far, near], true, true);
    expect([out.aimX, out.aimY]).toEqual([0, -1]);
    expect(out.moveX).toBe(1);
  });
  it('leaves the input alone when off, with no touch, with an aim given, or with nothing to aim at', () => {
    expect(withAutoAim(idle, me, [near], false, true)).toBe(idle);
    expect(withAutoAim(idle, me, [near], true, false)).toBe(idle);
    const aimed = { ...idle, aimX: 1 };
    expect(withAutoAim(aimed, me, [near], true, true)).toBe(aimed);
    expect(withAutoAim(idle, me, [], true, true)).toBe(idle);
  });
});
