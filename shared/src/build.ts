import { generateFloor } from './floor';
import type { ItemId } from './types';

/** The only items a floor offers: the item room's and the boss's. */
export function reachableItems(seed: number): ItemId[] {
  return generateFloor(seed).items.slice(0, 2);
}

/**
 * A client's reported build, reduced to what that floor could actually give:
 * reachable item ids, each at most once, in the order reported. Anything else is
 * dropped rather than rejected, so an honest client is never penalised.
 */
export function validateBuild(seed: number, items: unknown): ItemId[] {
  if (!Array.isArray(items)) return [];
  const allowed = reachableItems(seed);
  const kept: ItemId[] = [];
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const id = item as ItemId;
    if (allowed.includes(id) && !kept.includes(id)) kept.push(id);
  }
  return kept;
}

/** Duel starting health: full, or half (rounded up, at least one heart) after dying on the floor. */
export function duelHp(maxHp: number, died: boolean): number {
  return died ? Math.max(2, Math.ceil(maxHp / 2)) : maxHp;
}
