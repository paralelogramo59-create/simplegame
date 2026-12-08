import { TICK_RATE } from '@simplegame/shared';

/** Achievements kept on this phone only: what they are, and what a finished run earned. */
export interface Achievement {
  id: string;
  name: string;
  text: string;
}

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'andar', name: 'Primeiro andar', text: 'Conclua um andar' },
  { id: 'rapido', name: 'Sem enrolar', text: 'Conclua um andar em menos de 3 minutos' },
  { id: 'biblioteca', name: 'Rato de biblioteca', text: 'Conclua um andar da Biblioteca' },
  { id: 'comprador', name: 'Freguês', text: 'Compre os dois itens da loja num andar' },
  { id: 'sacrificio', name: 'Trato feito', text: 'Troque um contêiner de coração por um item raro' },
  { id: 'descida', name: 'Fundo do poço', text: 'Complete a Descida: quatro andares seguidos' },
  { id: 'rush', name: 'Matador de chefes', text: 'Complete o boss rush' },
  { id: 'rushDificil', name: 'Sem medo', text: 'Complete o boss rush no Difícil' },
  { id: 'pesadelo', name: 'Pesadelo acordado', text: 'Complete o boss rush no Pesadelo' },
  { id: 'rei', name: 'Rei sem coroa', text: 'Derrote o Rei da Masmorra sem levar dano' },
];

/** What a finished (or ended) run on a floor or boss rush showed. */
export interface RunFacts {
  /** The floor or the rush was finished (not died). */
  finished: boolean;
  rush: boolean;
  /** The floor was the last one of a descent. */
  descent: boolean;
  /** Boss rush level, 0 to 2. */
  level: number;
  /** The run's length in ticks. */
  ticks: number;
  /** The floor's phase (a rush has none worth counting). */
  phase: number;
  shopBought: number;
  shopOffers: number;
  sacrificed: boolean;
  /** The king's room was won with no health lost in it. */
  kingNoHit: boolean;
}

export const FAST_FLOOR_TICKS = 3 * 60 * TICK_RATE;

/** The achievements these facts earn (it is up to the caller to keep only the new ones). */
export function earned(r: RunFacts): string[] {
  const out: string[] = [];
  if (!r.rush && r.finished) {
    out.push('andar');
    if (r.ticks < FAST_FLOOR_TICKS) out.push('rapido');
    if (r.phase === 4) out.push('biblioteca');
  }
  if (r.descent && r.finished) out.push('descida');
  if (!r.rush && r.shopOffers > 0 && r.shopBought >= r.shopOffers) out.push('comprador');
  if (!r.rush && r.sacrificed) out.push('sacrificio');
  if (r.rush && r.finished) {
    out.push('rush');
    if (r.level >= 1) out.push('rushDificil');
    if (r.level >= 2) out.push('pesadelo');
    if (r.kingNoHit) out.push('rei');
  }
  return out;
}

const KEY = 'simplegame.achievements';

export function readUnlocked(storage: Pick<Storage, 'getItem'> | null): Set<string> {
  try {
    const raw = JSON.parse(storage?.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && ACHIEVEMENTS.some((a) => a.id === x)) : []);
  } catch {
    return new Set();
  }
}

/** Stores the new ones among `ids` and returns just those (empty when storage is unusable). */
export function unlock(storage: Pick<Storage, 'getItem' | 'setItem'> | null, ids: readonly string[]): Achievement[] {
  if (!storage) return [];
  const have = readUnlocked(storage);
  const fresh = ACHIEVEMENTS.filter((a) => ids.includes(a.id) && !have.has(a.id));
  if (fresh.length === 0) return [];
  try {
    storage.setItem(KEY, JSON.stringify([...have, ...fresh.map((a) => a.id)]));
  } catch {
    return [];
  }
  return fresh;
}
