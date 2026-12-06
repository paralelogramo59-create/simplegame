import { TICK_RATE } from '@simplegame/shared';

const KEY = 'simplegame.rushBest7';

/** A run's length (ticks) as m:ss.d. */
export function formatTime(ticks: number): string {
  const tenths = Math.floor((ticks / TICK_RATE) * 10);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths % 10}`;
}

/** The best (lowest) full-clear time on this phone, in ticks; null when there is none or storage is unusable. */
export function readBest(storage: Pick<Storage, 'getItem'> | null): number | null {
  try {
    const n = Number(storage?.getItem(KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/** Stores `ticks` when it beats the best; true when it did. Only full clears should call this. */
export function saveIfBest(storage: Pick<Storage, 'getItem' | 'setItem'> | null, ticks: number): boolean {
  const best = readBest(storage);
  if (best !== null && best <= ticks) return false;
  // Nothing to keep it in: no record to announce.
  if (!storage) return false;
  try {
    storage.setItem(KEY, String(ticks));
  } catch {
    return false;
  }
  return true;
}
