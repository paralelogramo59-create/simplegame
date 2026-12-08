/** What the shopkeeper and the devil clerk say, in the order they are picked (one at a time, never the same twice in a row). */

export const KEEPER_IDLE = [
  'Promoção! Tudo pelo preço de tudo.',
  'Fiado só amanhã.',
  'Leve dois! Quer dizer, leve um.',
  'Não é caro, é honesto.',
  'Aceito moeda. Elogio não.',
  'Esse aí é de família!',
];
export const KEEPER_BROKE = ['Falta moeda, campeão.', 'Sem moeda não tem milagre.', 'Vai catar mais moeda aí.'];
export const KEEPER_THANKS = ['Obrigado, volte sempre!', 'Já era, sem devolução.', 'Negócio fechado!'];

export const IMP_IDLE = [
  'Assina aqui. É rapidinho.',
  'Só um coraçãozinho. Ninguém vê.',
  'Letra miúda? Que letra miúda?',
  'Sem reembolso, tá?',
];
export const IMP_NEAR = ['Vai ficar só olhando?', 'Não morde. Eu sim.'];
export const IMP_DONE = ['Obrigado pela contribuição!', 'Foi um prazer fazer negócio.'];

/** A line from `lines` that is not `last` (the first one when there is only one). */
export function nextLine(lines: readonly string[], last: string | undefined, random: number): string {
  const pool = lines.filter((l) => l !== last);
  const from = pool.length > 0 ? pool : lines;
  return from[Math.min(from.length - 1, Math.floor(random * from.length))];
}
