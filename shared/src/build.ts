import { generateFloor } from './floor';
import type { ItemId } from './types';

/**
 * The only items a floor offers: the item room's two choices, the boss's item, the challenge
 * room's item, then (when the floor has those rooms) the secret room's, the shop's two and the
 * sacrifice room's.
 */
export function reachableItems(seed: number): ItemId[] {
  const f = generateFloor(seed);
  const [a, b, boss, chest, secret, shopA, shopB, sacrifice] = f.items;
  return [a, b, boss, chest,
    ...(f.secretId !== undefined ? [secret] : []),
    ...(f.shopId !== undefined ? [shopA, shopB] : []),
    ...(f.sacrificeId !== undefined ? [sacrifice] : [])];
}

/**
 * A client's reported build, reduced to what that floor could actually give:
 * reachable item ids, each at most once, in the order reported, and only one of
 * the item room's two choices (the first reported). Anything else is dropped
 * rather than rejected, so an honest client is never penalised.
 */
export function validateBuild(seed: number, items: unknown): ItemId[] {
  if (!Array.isArray(items)) return [];
  const [choiceA, choiceB, ...others] = reachableItems(seed);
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
    } else if (others.includes(id)) {
      kept.push(id);
    }
  }
  return kept;
}

/** Duel starting health: full, or half (rounded up, at least one heart) after dying on the floor. */
export function duelHp(maxHp: number, died: boolean): number {
  return died ? Math.max(2, Math.ceil(maxHp / 2)) : maxHp;
}
