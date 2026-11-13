import { createRng } from './rng';
import type { ItemId, Stats } from './types';

export interface ItemMod {
  stat: keyof Stats;
  op: 'add' | 'mul';
  value: number;
}

export interface ItemDef {
  id: ItemId;
  name: string;
  text: string;
  mods: ItemMod[];
}

const add = (stat: keyof Stats, value: number): ItemMod => ({ stat, op: 'add', value });
const mul = (stat: keyof Stats, value: number): ItemMod => ({ stat, op: 'mul', value });

export const ITEMS: Record<ItemId, ItemDef> = {
  cafe: { id: 'cafe', name: 'Café', text: 'Atira mais rápido', mods: [add('fireDelay', -2)] },
  bota: { id: 'bota', name: 'Bota Veloz', text: 'Anda mais rápido', mods: [add('speed', 15)] },
  luneta: { id: 'luneta', name: 'Luneta', text: 'Tiros vão mais longe', mods: [add('range', 45)] },
  pimenta: { id: 'pimenta', name: 'Pimenta', text: 'Tiros mais fortes', mods: [add('damage', 0.5)] },
  coracao: { id: 'coracao', name: 'Coração Extra', text: 'Mais um coração de vida', mods: [add('maxHp', 2)] },
  estilingue: {
    id: 'estilingue', name: 'Estilingue', text: 'Tiros mais rápidos e longos',
    mods: [add('shotSpeed', 40), add('range', 15)],
  },
  trevo: {
    id: 'trevo', name: 'Trevo Triplo', text: 'Três tiros de uma vez, um pouco mais lento',
    mods: [add('shotCount', 2), add('fireDelay', 3)],
  },
  agulha: { id: 'agulha', name: 'Agulha', text: 'Tiros atravessam inimigos', mods: [add('pierce', 1)] },
  bigorna: {
    id: 'bigorna', name: 'Bigorna', text: 'Tiros muito fortes, mais lentos',
    mods: [mul('damage', 1.6), add('fireDelay', 3)],
  },
  lupa: { id: 'lupa', name: 'Lupa', text: 'Tiros maiores e um pouco mais fortes', mods: [add('shotSize', 1.5), add('damage', 0.3)] },
};

export const STAT_CAPS: Record<keyof Stats, [number, number]> = {
  maxHp: [2, 12],
  speed: [40, 110],
  damage: [0.5, 5],
  fireDelay: [4, 30],
  shotSpeed: [80, 240],
  range: [50, 200],
  shotCount: [1, 5],
  pierce: [0, 1],
  shotSize: [1, 5],
};

/** Base stats, then each item's mods in pickup order, then every stat clamped to its cap. */
export function computeStats(base: Stats, items: ItemId[]): Stats {
  const stats = { ...base };
  for (const id of items) {
    for (const mod of ITEMS[id].mods) {
      stats[mod.stat] = mod.op === 'add' ? stats[mod.stat] + mod.value : stats[mod.stat] * mod.value;
    }
  }
  for (const key of Object.keys(STAT_CAPS) as (keyof Stats)[]) {
    const [min, max] = STAT_CAPS[key];
    stats[key] = Math.min(max, Math.max(min, stats[key]));
  }
  return stats;
}

/** All items in a seeded order. A floor draws its item-room and boss rewards from the front. */
export function floorItemPool(seed: number): ItemId[] {
  const rng = createRng(seed);
  const pool = Object.keys(ITEMS) as ItemId[];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}
