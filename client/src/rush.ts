import { TICK_RATE } from '@simplegame/shared';

const KEY = 'simplegame.rushBest8';
/** Normal keeps the old key (records stay); each harder level has its own. */
const keyOf = (level: number) => (level === 0 ? KEY : `${KEY}.${level}`);

/** A run's length (ticks) as m:ss.d. */
export function formatTime(ticks: number): string {
  const tenths = Math.floor((ticks / TICK_RATE) * 10);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths % 10}`;
}

/** The best (lowest) full-clear time on this phone, in ticks; null when there is none or storage is unusable. */
export function readBest(storage: Pick<Storage, 'getItem'> | null, level = 0): number | null {
  try {
    const n = Number(storage?.getItem(keyOf(level)));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/** Stores `ticks` when it beats the best; true when it did. Only full clears should call this. */
export function saveIfBest(storage: Pick<Storage, 'getItem' | 'setItem'> | null, ticks: number, level = 0): boolean {
  const best = readBest(storage, level);
  if (best !== null && best <= ticks) return false;
  // Nothing to keep it in: no record to announce.
  if (!storage) return false;
  try {
    storage.setItem(keyOf(level), String(ticks));
  } catch {
    return false;
  }
  return true;
}
