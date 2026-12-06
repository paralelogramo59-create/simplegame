import { generateFloor } from './floor';
import { heartsLost } from './floorSim';
import { computeStats } from './items';
import { DEFAULT_STATS } from './constants';
import type { Stats } from './types';
import type { ItemId } from './types';

/**
 * The only items a floor offers: the item room's two choices, the boss's item, the challenge
 * room's item, then (when the floor has those rooms) the shop's two and the sacrifice room's.
 */
export function reachableItems(seed: number): ItemId[] {
  const f = generateFloor(seed);
  const [a, b, boss, chest, , shopA, shopB, sacrifice] = f.items;
  return [a, b, boss, chest,
    ...(f.shopId !== undefined ? [shopA, shopB] : []),
    ...(f.sacrificeId !== undefined ? [sacrifice] : [])];
}

/**
 * A client's reported build, reduced to what that floor could actually give:
 * reachable item ids, each at most once, in the order reported, and only one of
 * the item room's two choices (the first reported). Anything else is dropped
 * rather than rejected, so an honest client is never penalised.
 */
/** Most items a build may carry from the shop and sacrifice rooms. */
export const MAX_EXTRA_ITEMS = 2;

export function validateBuild(seed: number, items: unknown): ItemId[] {
  if (!Array.isArray(items)) return [];
  const [choiceA, choiceB, ...others] = reachableItems(seed);
  const kept: ItemId[] = [];
  let choiceTaken = false;
  // The extra rooms cost coins or health the server cannot replay, so only so many items can honestly come from them.
  let extrasKept = 0;
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const id = item as ItemId;
    if (kept.includes(id)) continue;
    if (id === choiceA || id === choiceB) {
      if (choiceTaken) continue;
      choiceTaken = true;
      kept.push(id);
    } else if (others.includes(id)) {
      const extra = others.indexOf(id) >= 2;
      if (extra && extrasKept >= MAX_EXTRA_ITEMS) continue;
      if (extra) extrasKept++;
      kept.push(id);
    }
  }
  return kept;
}

/** Duel starting health: full, or half (rounded up, at least one heart) after dying on the floor. */
export function duelHp(maxHp: number, died: boolean): number {
  return died ? Math.max(2, Math.ceil(maxHp / 2)) : maxHp;
}

/** A duel fighter's stats from the build validated for a floor seed: the items' effects, less a heart container if they took the sacrifice. */
export function duelStats(seed: number, items: ItemId[]): Stats {
  return computeStats({ ...DEFAULT_STATS, maxHp: DEFAULT_STATS.maxHp - heartsLost(generateFloor(seed), items) }, items);
}
