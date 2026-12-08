import type { ItemMod, ItemSpec } from './itemData';
import type { NumericStat } from './types';

/** What a stat change reads like, in the Mochila. Only changes that are not already obvious from the item's name need a line. */
const hearts = (halves: number): string => {
  const n = Math.abs(halves) / 2;
  if (n === 0.5) return 'meio coração';
  return n === 1 ? 'um coração' : `${String(n).replace('.', ',')} corações`;
};
const pct = (v: number): string => `${Math.round(v * 100)}%`;
const times = (v: number, one: string, many: string): string => (v === 1 ? one : many.replace('#', String(v)));

const TEXT: Partial<Record<NumericStat, (v: number) => string>> = {
  maxHp: (v) => (v > 0 ? `Mais ${hearts(v)} de vida` : `Menos ${hearts(v)} de vida`),
  speed: (v) => (v > 0 ? 'Anda mais rápido' : 'Anda mais devagar'),
  damage: (v) => (v > 0 ? 'Tiros mais fortes' : 'Tiros mais fracos'),
  fireDelay: (v) => (v < 0 ? 'Atira mais rápido' : 'Atira mais devagar'),
  shotSpeed: (v) => (v > 0 ? 'Tiros mais rápidos' : 'Tiros mais lentos'),
  range: (v) => (v > 0 ? 'Tiros vão mais longe' : 'Tiros vão menos longe'),
  shotCount: (v) => times(v, 'Um tiro a mais por vez', 'Mais # tiros por vez'),
  pierce: () => 'Tiros atravessam os monstros',
  shotSize: (v) => (v > 0 ? 'Tiros maiores' : 'Tiros menores'),
  bounce: (v) => times(v, 'Tiros quicam uma vez nas paredes', 'Tiros quicam # vezes nas paredes'),
  homing: () => 'Tiros fazem curva até o alvo mais perto',
  spread: (v) => (v < 0 ? 'Vários tiros saem mais juntos' : 'Vários tiros se abrem mais'),
  back: () => 'Também atira para trás',
  side: () => 'Também atira para os lados',
  echo: () => 'Cada tiro se repete logo depois, um pouco mais fraco',
  pop: () => 'Tiro que chega ao fim do alcance estoura em quatro',
  wobble: () => 'Tiros balançam de um lado para o outro',
  crit: (v) => `${pct(v)} de chance de tiro crítico (dano dobrado)`,
  knock: (v) => (v >= 2 ? 'Tiros empurram bastante os monstros' : 'Tiros empurram os monstros'),
  orbit: (v) => times(v, 'Um corpo gira em volta de você: segura tiros e machuca monstros', '# corpos giram em volta de você: seguram tiros e machucam monstros'),
  chain: (v) => times(v, 'Raios e choques pulam mais uma vez', 'Raios e choques pulam mais # vezes'),
  fire: () => 'Tiros queimam o monstro',
  poison: (v) => (v >= 2 ? 'Tiros envenenam forte (o veneno acumula)' : 'Tiros envenenam (o veneno acumula)'),
  ice: () => 'Tiros esfriam: o monstro fica lento e, no terceiro acerto, congela',
  shock: (v) => (v >= 2 ? 'Tiros dão choque forte que pula para os vizinhos' : 'Tiros dão choque que pula para os vizinhos'),
  wet: () => 'Tiros molham o monstro',
  oil: () => 'Tiros deixam o monstro oleoso (pega fogo fácil)',
  fear: () => 'Monstros se assustam e fogem (só no andar)',
  mark: () => 'Monstro marcado leva 15% mais dano',
  armor: (v) => `Ganha ${hearts(v)} azul de armadura`,
  dodge: (v) => `${pct(v)} de chance de desviar de um golpe`,
  iframes: () => 'Demora mais para poder ser machucado de novo',
  thorns: () => 'Monstro que encosta em você leva dano',
  revive: () => 'Uma vez, volta da morte',
  nova: () => 'Ao levar um golpe, solta um círculo de tiros',
  eraser: () => 'Ao levar um golpe, apaga os tiros inimigos',
  panic: () => 'Ao levar um golpe, corre mais por um instante (só no andar)',
  whistle: () => 'Ao levar um golpe, congela os monstros por um instante (só no andar)',
  slowBullets: () => 'Tiros inimigos ficam mais lentos perto de você',
  lowHp: () => 'Com um coração só, bate 50% mais forte',
  fullHp: () => 'Com a vida cheia, bate 25% mais forte',
  still: () => 'Parado por um segundo, bate 40% mais forte',
  streak: () => 'Abates em sequência fazem bater mais forte (até 40%)',
  killHeal: () => 'A cada 8 abates, recupera meio coração',
  killBoom: () => 'Monstro que morre explode',
  contagion: () => 'Monstro que morre queimando ou envenenado passa o efeito para os vizinhos',
  clearShield: () => 'Cada sala limpa dá meio coração azul',
  growth: () => 'Cada sala limpa aumenta o dano, até levar um golpe',
  coinDmg: () => 'Quanto mais moedas, mais dano',
  magnet: () => 'Moedas e corações vêm de mais longe até você',
  luck: () => 'Mais chance de moeda e coração nas salas',
  discount: () => 'Tudo na loja custa uma moeda a menos',
  reveal: () => 'O mapa inteiro aparece',
  killCoin: () => 'Monstros às vezes soltam moeda ao morrer',
  grazeHeal: () => 'A cada 10 tiros inimigos que passam raspando, recupera meio coração',
  grazeDmg: () => 'Tiro inimigo que passa raspando: bate mais forte por um tempo',
  grazeShock: () => 'Tiro inimigo que passa raspando: solta um choque no monstro mais perto',
  rainbow: () => 'Cada tiro muda de elemento: fogo, gelo, veneno, choque',
  chaosShot: () => 'Cada tiro ganha um truque aleatório',
};

const SHOT_TEXT: Record<string, string> = {
  foguete: 'Tiro vira um foguete: sai devagar, acelera e explode',
  onda: 'Tiro vira uma onda de som: lenta, larga, empurra os monstros e apaga os tiros inimigos',
};

/** What an item really does, one effect per line, for items that have no hand-written text. */
export function describeItem(spec: Pick<ItemSpec, 'mods' | 'shot'>): string {
  const lines: string[] = [];
  if (spec.shot && SHOT_TEXT[spec.shot]) lines.push(SHOT_TEXT[spec.shot]);
  const seen = new Set<string>();
  for (const mod of spec.mods) {
    const text = line(mod);
    if (!seen.has(text)) lines.push(text);
    seen.add(text);
  }
  return lines.join('; ');
}

function line(mod: ItemMod): string {
  if (mod.op === 'mul') return `${mod.stat === 'damage' ? 'Dano' : mod.stat} ×${mod.value}`;
  const f = TEXT[mod.stat];
  return f ? f(mod.value) : `${mod.stat} ${mod.value > 0 ? '+' : ''}${mod.value}`;
}

/** Stats whose effect only exists on the floor, never in a duel. An item with nothing else does nothing in a duel. */
export const FLOOR_ONLY: ReadonlySet<NumericStat> = new Set<NumericStat>([
  'knock', 'fear', 'panic', 'whistle', 'slowBullets', 'killHeal', 'killBoom', 'contagion', 'clearShield', 'growth', 'streak',
  'coinDmg', 'magnet', 'luck', 'discount', 'reveal', 'killCoin', 'grazeHeal', 'grazeDmg', 'grazeShock', 'tea', 'split',
]);
