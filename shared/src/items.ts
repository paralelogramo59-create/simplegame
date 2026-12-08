import { ITEM_DATA, type FamilyId, type ItemMod, type ItemSpec } from './itemData';
import { describeItem, FLOOR_ONLY } from './itemText';
import { createRng } from './rng';
import { DEFAULT_STATS } from './constants';
import { FAMILIES, FAMILY_IDS, FAMILY_TRIO, SYNERGIES, SYNERGY_BY_ID, tagsOf, type Synergy, type Tag } from './synergy';
import type { ItemId, NumericStat, Stats } from './types';

export type { FamilyId, ItemMod, ItemSpec } from './itemData';

/** An item as the game uses it: what it is, what it does (always filled in), and whether it does anything in a duel. */
export interface ItemDef extends ItemSpec {
  id: ItemId;
  text: string;
  /** False when everything the item does only works on the floor. */
  duel: boolean;
}

export const ITEMS = Object.fromEntries(
  (Object.keys(ITEM_DATA) as ItemId[]).map((id) => {
    const spec: ItemSpec = ITEM_DATA[id];
    const duel = spec.shot !== undefined || spec.mods.some((m) => !FLOOR_ONLY.has(m.stat));
    return [id, { ...spec, id, text: spec.text ?? describeItem(spec), duel } satisfies ItemDef];
  }),
) as Record<ItemId, ItemDef>;

export const STAT_CAPS: Record<NumericStat, [number, number]> = {
  maxHp: [2, 12],
  speed: [40, 110],
  damage: [0.5, 5],
  fireDelay: [4, 30],
  shotSpeed: [80, 240],
  range: [50, 280],
  shotCount: [1, 5],
  pierce: [0, 1],
  shotSize: [1, 5],
  bounce: [0, 3],
  homing: [0, 1],
  shield: [0, 1],
  vampire: [0, 1],
  split: [0, 1],
  rage: [0, 1],
  tea: [0, 1],
  back: [0, 1], side: [0, 1], spread: [0.05, 0.5], echo: [0, 1], pop: [0, 1], wobble: [0, 1], crit: [0, 0.75],
  knock: [0, 4], orbit: [0, 3], chain: [0, 3],
  fire: [0, 3], poison: [0, 3], ice: [0, 3], shock: [0, 3], wet: [0, 3], oil: [0, 3], fear: [0, 3], mark: [0, 3],
  armor: [0, 8], dodge: [0, 0.5], iframes: [0, 30],
  thorns: [0, 2], revive: [0, 1], nova: [0, 1], eraser: [0, 1], panic: [0, 1], whistle: [0, 1], slowBullets: [0, 1],
  lowHp: [0, 1], fullHp: [0, 1], still: [0, 1], streak: [0, 1],
  killHeal: [0, 1], killBoom: [0, 1], contagion: [0, 1], clearShield: [0, 1], growth: [0, 1],
  coinDmg: [0, 1], magnet: [0, 2], luck: [0, 4], discount: [0, 1], reveal: [0, 1], killCoin: [0, 1],
  grazeHeal: [0, 1], grazeDmg: [0, 1], grazeShock: [0, 1],
  rainbow: [0, 1], chaosShot: [0, 1],
};

/**
 * Base stats, then each item's mods in pickup order, then the family bonuses, then every stat
 * clamped to its cap; then the build's combinations are found and their tweaks applied. The shot
 * kind is the newest shot item's.
 */
export function computeStats(base: Stats, items: ItemId[]): Stats {
  const stats = { ...base, syn: [] as string[] };
  const apply = (mod: ItemMod) => {
    stats[mod.stat] = mod.op === 'add' ? stats[mod.stat] + mod.value : stats[mod.stat] * mod.value;
  };
  let shotItems = 0;
  const owned: Partial<Record<FamilyId, number>> = {};
  for (const id of items) {
    const def = ITEMS[id];
    def.mods.forEach(apply);
    if (def.shot) {
      stats.shot = def.shot;
      shotItems++;
    }
    owned[def.fam] = (owned[def.fam] ?? 0) + 1;
  }
  for (const fam of FAMILY_IDS) if ((owned[fam] ?? 0) >= FAMILY_TRIO) FAMILIES[fam].bonus.forEach(apply);
  clamp(stats);
  const tags = tagsOf(stats, shotItems);
  for (const s of SYNERGIES) {
    if (!s.needs.every((t) => tags.has(t))) continue;
    stats.syn.push(s.id);
    s.apply?.(stats);
  }
  clamp(stats);
  return stats;
}

function clamp(stats: Stats): void {
  for (const key of Object.keys(STAT_CAPS) as NumericStat[]) {
    const [min, max] = STAT_CAPS[key];
    stats[key] = Math.min(max, Math.max(min, stats[key]));
  }
}

/** The families a build has completed (three or more of one). */
export function familyTrios(items: ItemId[]): FamilyId[] {
  const owned: Partial<Record<FamilyId, number>> = {};
  for (const id of items) owned[ITEMS[id].fam] = (owned[ITEMS[id].fam] ?? 0) + 1;
  return FAMILY_IDS.filter((f) => (owned[f] ?? 0) >= FAMILY_TRIO);
}

/** Tags an item gives on its own (computed once), to find which items work together without building every pair. */
let itemTags: Map<ItemId, Set<Tag>> | undefined;
const tagsOfItem = (id: ItemId): Set<Tag> => {
  itemTags ??= new Map((Object.keys(ITEMS) as ItemId[]).map((i) => [i, tagsOf(computeStats(DEFAULT_STATS, [i]), ITEMS[i].shot ? 1 : 0)]));
  return itemTags.get(id)!;
};

/** The combinations that taking `id` would bring alive in a build that holds `owned` (a hint on a pedestal; empty if none or already held). */
export function newCombos(owned: ItemId[], id: ItemId): Synergy[] {
  if (owned.includes(id)) return [];
  const before = new Set(computeStats(DEFAULT_STATS, owned).syn);
  return computeStats(DEFAULT_STATS, [...owned, id]).syn.filter((s) => !before.has(s)).map((s) => SYNERGY_BY_ID.get(s)!);
}

/** True when the two items together complete a good combination neither makes alone (by tags; close enough to steer the pool). */
export function worksWith(a: ItemId, b: ItemId): boolean {
  const ta = tagsOfItem(a), tb = tagsOfItem(b);
  return SYNERGIES.some((s) => s.good && s.needs.every((t) => ta.has(t) || tb.has(t)) && !s.needs.every((t) => ta.has(t)) && !s.needs.every((t) => tb.has(t)));
}

const POOL_CACHE_MAX = 256;
const poolCache = new Map<number, ItemId[]>();

/**
 * All items in a seeded order. A floor draws its item-room and boss rewards from the front.
 * Slots: 0 and 1 are the item room's two choices, 2 the boss's (rare), 3 the chest's, 4 spare,
 * 5 and 6 the shop's, 7 the sacrifice room's (rare). Now and then the chest's item and one of
 * the choices are swapped for ones that work with what the boss gives, so most floors offer a
 * combination without forcing one.
 */
export function floorItemPool(seed: number): ItemId[] {
  const cached = poolCache.get(seed);
  if (cached) return [...cached];
  const pool = shuffledPool(seed);
  const rng = createRng((seed ^ 0x5bd1e995) >>> 0);
  const spare = (): ItemId[] => pool.filter((id, i) => i > 7 && !ITEMS[id].rare);
  const swapIn = (slot: number, partners: ItemId[], chance: number) => {
    if (rng() >= chance) return;
    const options = spare().filter((id) => partners.some((p) => worksWith(id, p)));
    if (options.length === 0) return;
    const pick = options[Math.floor(rng() * options.length)];
    const at = pool.indexOf(pick);
    [pool[slot], pool[at]] = [pool[at], pool[slot]];
  };
  swapIn(3, [pool[2]], BIAS_CHEST);
  swapIn(0, [pool[2], pool[3]], BIAS_CHOICE);
  if (poolCache.size >= POOL_CACHE_MAX) poolCache.delete(poolCache.keys().next().value!);
  poolCache.set(seed, [...pool]);
  return pool;
}
/** How often the chest's item is picked to work with the boss's, and the first choice with the boss's or the chest's. */
export const BIAS_CHEST = 0.2;
export const BIAS_CHOICE = 0.15;

function shuffledPool(seed: number): ItemId[] {
  const rng = createRng(seed);
  const pool = Object.keys(ITEMS) as ItemId[];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  // The boss's reward (slot 2) and the sacrifice room's (slot 7) are rare ones; the item room's two, the chest's and the shop slots are not.
  const take = (slot: number) => {
    const rare = pool.findIndex((id, i) => ITEMS[id].rare && i !== 2 && i !== 7);
    [pool[slot], pool[rare]] = [pool[rare], pool[slot]];
  };
  if (!ITEMS[pool[2]].rare) take(2);
  if (!ITEMS[pool[7]].rare) take(7);
  for (const slot of [0, 1, 3, 4, 5, 6]) {
    if (!ITEMS[pool[slot]].rare) continue;
    const common = pool.findIndex((id, i) => i > 7 && !ITEMS[id].rare);
    [pool[slot], pool[common]] = [pool[common], pool[slot]];
  }
  return pool;
}
