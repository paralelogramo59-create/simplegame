import type { Input } from '@simplegame/shared';
import { localStore } from './record';

/** Options kept on this phone: effects and music volume, touch stick size, auto-aim. */
export interface Settings {
  /** 0 to 1. */
  sfx: number;
  music: number;
  /** Touch stick radius, as a multiple of the usual one. */
  stick: number;
  /** While a touch is down and the aim stick is idle, aim at the nearest enemy. */
  autoAim: boolean;
}

export const DEFAULT_SETTINGS: Settings = { sfx: 1, music: 1, stick: 1, autoAim: false };
export const VOLUMES: readonly number[] = [0, 0.25, 0.5, 0.75, 1];
export const STICK_SIZES: readonly { name: string; scale: number }[] = [
  { name: 'Pequeno', scale: 0.8 }, { name: 'Médio', scale: 1 }, { name: 'Grande', scale: 1.3 },
];
const KEY = 'simplegame.settings';

const pick = (v: unknown, allowed: readonly number[], fallback: number) =>
  typeof v === 'number' && allowed.includes(v) ? v : fallback;

export function readSettings(storage: Pick<Storage, 'getItem'> | null): Settings {
  try {
    const raw = JSON.parse(storage?.getItem(KEY) ?? '{}');
    return {
      sfx: pick(raw?.sfx, VOLUMES, DEFAULT_SETTINGS.sfx),
      music: pick(raw?.music, VOLUMES, DEFAULT_SETTINGS.music),
      stick: pick(raw?.stick, STICK_SIZES.map((s) => s.scale), DEFAULT_SETTINGS.stick),
      autoAim: raw?.autoAim === true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(storage: Pick<Storage, 'setItem'> | null, s: Settings): void {
  try {
    storage?.setItem(KEY, JSON.stringify(s));
  } catch { /* not persisted */ }
}

let current: Settings = readSettings(localStore());

export const settings = (): Settings => current;

export function updateSettings(change: Partial<Settings>): Settings {
  current = { ...current, ...change };
  saveSettings(localStore(), current);
  return current;
}

/** The next value in a list after `value` (wrapping round). */
export function nextIn<T>(list: readonly T[], value: T): T {
  const i = list.indexOf(value);
  return list[(i + 1) % list.length];
}

/**
 * Auto-aim: when a touch is down and the aim stick is idle, aim at the nearest target; any
 * aim the player gives (or no touch at all) is left alone.
 */
export function withAutoAim(input: Input, from: { x: number; y: number }, targets: readonly { x: number; y: number }[], on: boolean, touching: boolean): Input {
  if (!on || !touching || input.aimX !== 0 || input.aimY !== 0 || targets.length === 0) return input;
  let best = targets[0], bestD = Infinity;
  for (const t of targets) {
    const d = Math.hypot(t.x - from.x, t.y - from.y);
    if (d < bestD) { best = t; bestD = d; }
  }
  if (bestD === 0) return input;
  return { ...input, aimX: (best.x - from.x) / bestD, aimY: (best.y - from.y) / bestD };
}
