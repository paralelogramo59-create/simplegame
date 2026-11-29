/** Vibration on hits and knockouts, where the phone supports it (not iPhone). Off with "Som". */
import { isMuted } from './sfx';

export type Buzz = 'hurt' | 'knockout';

export function vibrationFor(buzz: Buzz, muted: boolean): number | number[] | null {
  if (muted) return null;
  return buzz === 'hurt' ? 40 : [120, 60, 200];
}

interface Vibrator {
  vibrate?: (pattern: number | number[]) => boolean;
}

export function buzz(kind: Buzz, nav: Vibrator = navigator as Vibrator): void {
  const pattern = vibrationFor(kind, isMuted());
  if (pattern === null || !nav.vibrate) return;
  try {
    nav.vibrate(pattern);
  } catch { /* refused (no user gesture yet, or blocked) */ }
}
