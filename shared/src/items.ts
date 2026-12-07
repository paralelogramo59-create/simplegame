import { createRng } from './rng';
import type { ShotKind } from './shots';
import type { ItemId, NumericStat, Stats } from './types';

export interface ItemMod {
  stat: NumericStat;
  op: 'add' | 'mul';
  value: number;
}

export interface ItemDef {
  id: ItemId;
  /** A rare item: only a boss's reward (and the sacrifice room) gives it. */
  rare?: boolean;
  name: string;
  text: string;
  mods: ItemMod[];
  /** A shot item: the build shoots this kind while it is the newest shot item. */
  shot?: ShotKind;
}

const add = (stat: NumericStat, value: number): ItemMod => ({ stat, op: 'add', value });
const mul = (stat: NumericStat, value: number): ItemMod => ({ stat, op: 'mul', value });

export const ITEMS: Record<ItemId, ItemDef> = {
  cafe: { id: 'cafe', name: 'Café Coado na Meia', text: 'Atira mais rápido', mods: [add('fireDelay', -2)] },
  bota: { id: 'bota', name: 'Chinelo Turbinado', text: 'Anda mais rápido', mods: [add('speed', 15)] },
  luneta: { id: 'luneta', name: 'Binóculo Fundo de Garrafa', text: 'Tiros vão mais longe', mods: [add('range', 45)] },
  pimenta: { id: 'pimenta', name: 'Molho de Pimenta Vencido', text: 'Tiros mais fortes', mods: [add('damage', 0.5)] },
  coracao: { id: 'coracao', name: 'Coração de Galinha', text: 'Mais um coração de vida', mods: [add('maxHp', 2)] },
  estilingue: {
    id: 'estilingue', name: 'Bodoque', text: 'Tiros mais rápidos e longos',
    mods: [add('shotSpeed', 40), add('range', 15)],
  },
  trevo: {
    id: 'trevo', name: 'Cacho de Uva Podre', text: 'Três tiros de uma vez, um pouco mais lento',
    mods: [add('shotCount', 2), add('fireDelay', 3)],
  },
  agulha: { id: 'agulha', name: 'Dente de Leite', text: 'Tiros atravessam inimigos', mods: [add('pierce', 1)] },
  bigorna: {
    id: 'bigorna', name: 'Tijolo Baiano', text: 'Tiros muito fortes, mais lentos',
    mods: [mul('damage', 1.6), add('fireDelay', 3)],
  },
  lupa: { id: 'lupa', name: 'Bola de Gude Gigante', text: 'Tiros maiores e um pouco mais fortes', mods: [add('shotSize', 1.5), add('damage', 0.3)] },
  ricochete: { id: 'ricochete', name: 'Chiclete Mascado', text: 'Tiros quicam uma vez nas paredes', mods: [add('bounce', 1)] },
  teleguiado: { id: 'teleguiado', name: 'Olho de Vidro', text: 'Tiros fazem curva até o alvo mais perto', mods: [add('homing', 1)] },
  escudo: { id: 'escudo', name: 'Tampa de Panela', text: 'Bloqueia um golpe e recarrega em 8 segundos', mods: [add('shield', 1)] },
  vampiro: { id: 'vampiro', name: 'Dentadura de Vampiro', text: 'A cada 3 acertos, recupera meio coração', mods: [add('vampire', 1)] },
  martelo: { id: 'martelo', name: 'Marreta do Pedreiro', text: 'Muito mais dano, atira mais devagar', mods: [add('damage', 1), add('fireDelay', 4)] },
  arco: {
    id: 'arco', name: 'Espeto de Churrasco', text: 'Tiros muito rápidos e um pouco mais fortes, atira mais devagar',
    mods: [add('shotSpeed', 80), add('damage', 0.3), add('fireDelay', 3)],
  },
  pocaoAzul: { id: 'pocaoAzul', name: 'Energético Genérico', text: 'Anda e atira mais rápido', mods: [add('speed', 12), add('fireDelay', -2)] },
  pocaoVerde: { id: 'pocaoVerde', name: 'Marmita da Vó', text: 'Mais dois corações, anda mais devagar', mods: [add('maxHp', 4), add('speed', -12)] },
  laser: {
    id: 'laser', name: 'Ponteiro Laser do Camelô', text: 'Tiro vira um laser que atravessa tudo na linha',
    mods: [add('fireDelay', 4)], shot: 'laser',
  },
  raio: {
    id: 'raio', name: 'Pilha de Controle Remoto', text: 'Tiro vira um raio que se curva até o inimigo e pula entre alvos',
    mods: [add('fireDelay', 2), mul('damage', 0.5)], shot: 'raio',
  },
  bomba: {
    id: 'bomba', name: 'Bombinha de São João', text: 'Tiros explodem e quebram pedras e caixotes',
    mods: [add('fireDelay', 3)], shot: 'bomba',
  },
  bumerangue: {
    id: 'bumerangue', name: 'Chinelo da Mãe', text: 'O tiro vai e volta, acertando na ida e na volta',
    mods: [add('fireDelay', 2)], shot: 'bumerangue',
  },
  botijao: {
    id: 'botijao', name: 'Botijão de Gás', text: 'Segure a mira para carregar; solte para um jato que fica na tela e queima quem ficar nele',
    mods: [], shot: 'botijao',
  },
  lencol: {
    id: 'lencol', name: 'Lençol de Fantasma', text: 'Tiros atravessam pedras, caixotes e pilares',
    mods: [], shot: 'lencol',
  },
  estilhaco: {
    id: 'estilhaco', name: 'Estilhaço de Vidro', text: 'Cada tiro que acerta racha em dois estilhaços contra os monstros (com Chiclete ou Olho de Vidro, eles herdam o efeito); não faz efeito no duelo',
    mods: [add('split', 1)],
  },
  cebola: {
    id: 'cebola', name: 'Casca de Cebola', text: 'Depois de levar dano, atira bem mais rápido por 5 segundos',
    mods: [add('rage', 1)],
  },
  boldo: {
    id: 'boldo', name: 'Chá de Boldo', text: 'Limpar uma sala cura meio coração',
    mods: [add('tea', 1)],
  },
  coroa: {
    id: 'coroa', name: 'Coroa de Lata', rare: true, text: 'Um coração a mais, tiros mais fortes e mais longos',
    mods: [add('maxHp', 2), add('damage', 0.5), add('range', 20)],
  },
  estrela: {
    id: 'estrela', name: 'Estrela Cadente', rare: true, text: 'Um tiro a mais por vez e tiros 25% mais fortes',
    mods: [add('shotCount', 1), mul('damage', 1.25)],
  },
  relogio: {
    id: 'relogio', name: 'Relógio Parado', rare: true, text: 'Atira bem mais rápido e anda um pouco mais rápido',
    mods: [add('fireDelay', -3), add('speed', 10)],
  },
};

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
 * Base stats, then each item's mods in pickup order, then every stat clamped to its cap. The
 * shot kind is the newest shot item's.
 */
export function computeStats(base: Stats, items: ItemId[]): Stats {
  const stats = { ...base, syn: [] as string[] };
  for (const id of items) {
    for (const mod of ITEMS[id].mods) {
      stats[mod.stat] = mod.op === 'add' ? stats[mod.stat] + mod.value : stats[mod.stat] * mod.value;
    }
    stats.shot = ITEMS[id].shot ?? stats.shot;
  }
  for (const key of Object.keys(STAT_CAPS) as NumericStat[]) {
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
