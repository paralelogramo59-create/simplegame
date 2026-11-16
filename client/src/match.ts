import { FLOOR_ROOMS, ITEMS, type ItemId } from '@simplegame/shared';

/** "Rodada 2 · 1 x 0" in best of 3; nothing in a single-round match. */
export function scoreLine(mode: string, round: number, mine: number, theirs: number): string {
  return mode === 'bo3' ? `Rodada ${round} · ${mine} x ${theirs}` : '';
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
  const answered = typeof (error as { code?: unknown })?.code === 'number';
  if (!answered) return 'Servidor offline';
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
