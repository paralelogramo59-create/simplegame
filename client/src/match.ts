import { FLOOR_ROOMS, ITEMS, VERSION_MISMATCH, type ItemId } from '@simplegame/shared';

/** "Rodada 2 · 1 x 0" in best of 3; nothing in a single-round match. */
export function scoreLine(mode: string, round: number, mine: number, theirs: number): string {
  return mode === 'bo3' ? `Rodada ${round} · ${mine} x ${theirs}` : '';
}

/** The room's scoreboard across rematches: matches won by each side; nothing until a second match could have been played. */
export function roomScoreLine(mine: number, theirs: number): string {
  return mine + theirs >= 1 ? `Placar da sala: você ${mine} x ${theirs}` : '';
}

/** Item names of a build, as the results screen lists them. */
export function buildLine(items: readonly string[]): string {
  if (items.length === 0) return 'Sem itens';
  return items.map((id) => ITEMS[id as ItemId]?.name ?? id).join(', ');
}

export function rivalProgressLine(cleared: number, done: boolean): string {
  return done ? 'Oponente terminou o andar' : `Oponente: ${cleared}/${FLOOR_ROOMS} salas`;
}

/** Title of the round result; `roundWinner` is a session id, '' for a draw. */
export function roundTitle(roundWinner: string, me: string): string {
  if (roundWinner === '') return 'Rodada empatada';
  return roundWinner === me ? 'Você venceu a rodada!' : 'Você perdeu a rodada';
}

/**
 * Message for a failed create or join. An error carrying a numeric `code` came from the
 * server (it answered and refused); anything else means the server never answered.
 */
export function joinErrorNotice(error: unknown, joining: boolean): string {
  const code = (error as { code?: unknown })?.code;
  // The page is older (or newer) than the server: only a reload fixes it.
  if (code === VERSION_MISMATCH) return 'Nova versão do jogo. Recarregue a página.';
  // No code: the server never answered. 5xx: a proxy answered for a game server that is down,
  // except 520-526, the codes Colyseus itself uses to refuse a room (full, closed, not found).
  const refused = typeof code === 'number' && code >= 520 && code <= 526;
  if (typeof code !== 'number' || (code >= 500 && code < 600 && !refused)) return 'Servidor offline';
  return joining ? 'Sala cheia ou fechada' : 'Não foi possível criar a sala';
}

/** Minimum time between two sends of the same floor report. */
export const FLOOR_DONE_RESEND_MS = 3000;

/**
 * Whether to send this phone's floor report again. A message sent into a socket that is
 * dying (e.g. Wi-Fi to 4G) is lost without an error, so the report repeats until the
 * server's state shows it recorded. The server ignores duplicates.
 */
export function floorDoneResendDue(s: {
  phase: string;
  doneSeed: number | null;
  seed: number;
  serverDone: boolean;
  now: number;
  lastSent: number;
}): boolean {
  return s.phase === 'floor' && s.doneSeed === s.seed && !s.serverDone && s.now - s.lastSent >= FLOOR_DONE_RESEND_MS;
}

/**
 * Why the match ended, from this player's side. `rivalLeft` matters for leaves: a match
 * can end without a winner when the player who waited out the rival's floor leaves.
 */
export function reasonLine(reason: string, won: boolean, rivalLeft: boolean): string {
  if (reason === 'saiu') return rivalLeft ? 'O oponente saiu' : 'Você saiu';
  if (reason === 'conexao') return rivalLeft ? 'O oponente perdeu a conexão' : 'Você perdeu a conexão';
  if (reason === 'inativo') return won ? 'Oponente inativo' : 'Você ficou inativo';
  return '';
}

/**
 * Two-tap confirmation for actions that cost the match ("Sair"): the first tap arms it,
 * a second within `windowMs` confirms. Returns a tap handler that says whether to act.
 */
export function createTapConfirm(windowMs: number): (now: number) => boolean {
  let armedAt: number | null = null;
  return (now) => {
    if (armedAt !== null && now - armedAt <= windowMs) {
      armedAt = null;
      return true;
    }
    armedAt = now;
    return false;
  };
}

/**
 * Whether this phone practises: its floor for this round is done and the rival's is not.
 * The second to finish skips it (the countdown is a round trip away).
 */
export function practising(phase: string, seed: number, doneSeed: number | null, rivalDone: boolean): boolean {
  return phase === 'floor' && doneSeed === seed && !rivalDone;
}
