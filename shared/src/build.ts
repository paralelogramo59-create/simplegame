import { generateFloor } from './floor';
import type { ItemId } from './types';

/** The only items a floor offers: the item room's two choices, then the boss's item. */
export function reachableItems(seed: number): ItemId[] {
  return generateFloor(seed).items.slice(0, 3);
}

/**
 * A client's reported build, reduced to what that floor could actually give:
 * reachable item ids, each at most once, in the order reported, and only one of
 * the item room's two choices (the first reported). Anything else is dropped
 * rather than rejected, so an honest client is never penalised.
 */
export function validateBuild(seed: number, items: unknown): ItemId[] {
  if (!Array.isArray(items)) return [];
  const [choiceA, choiceB, bossItem] = reachableItems(seed);
  const kept: ItemId[] = [];
  let choiceTaken = false;
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const id = item as ItemId;
    if (kept.includes(id)) continue;
    if (id === choiceA || id === choiceB) {
      if (choiceTaken) continue;
      choiceTaken = true;
      kept.push(id);
    } else if (id === bossItem) {
      kept.push(id);
    }
  }
  return kept;
}

/** Duel starting health: full, or half (rounded up, at least one heart) after dying on the floor. */
export function duelHp(maxHp: number, died: boolean): number {
  return died ? Math.max(2, Math.ceil(maxHp / 2)) : maxHp;
}
