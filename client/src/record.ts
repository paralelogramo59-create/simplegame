import { matchWinner } from '@simplegame/shared';

/** Online wins and losses, kept on this phone only. */
export interface WinLoss {
  wins: number;
  losses: number;
  draws: number;
}

export type Outcome = 'win' | 'loss' | 'draw';

const KEY = 'simplegame.record';
const PLAYING = new Set(['floor', 'countdown', 'fight', 'roundOver']);

/** The phone's storage, or null where even touching it throws (some private modes). */
export function localStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

export function readRecord(storage: Pick<Storage, 'getItem'> | null): WinLoss {
  try {
    const raw = JSON.parse(storage?.getItem(KEY) ?? '{}');
    return { wins: count(raw?.wins), losses: count(raw?.losses), draws: count(raw?.draws) };
  } catch {
    return { wins: 0, losses: 0, draws: 0 };
  }
}

export function addResult(r: WinLoss, result: Outcome): WinLoss {
  return {
    wins: r.wins + (result === 'win' ? 1 : 0),
    losses: r.losses + (result === 'loss' ? 1 : 0),
    draws: r.draws + (result === 'draw' ? 1 : 0),
  };
}

export function saveRecord(storage: Pick<Storage, 'setItem'> | null, r: WinLoss): void {
  try {
    storage?.setItem(KEY, JSON.stringify(r));
  } catch { /* not persisted */ }
}

export function recordLine(r: WinLoss): string {
  if (r.wins + r.losses + r.draws === 0) return '';
  return `Vitórias ${r.wins} · Derrotas ${r.losses}` + (r.draws > 0 ? ` · Empates ${r.draws}` : '');
}

/** A match is counted when it ends: the change into 'over' (a rematch ends in a new one). */
export function shouldCount(previousPhase: string, phase: string): boolean {
  return phase === 'over' && previousPhase !== 'over';
}

/** The result for this phone from the match winner ('' is a draw). */
export function outcomeOf(winner: string | null, me: string): Outcome {
  return !winner ? 'draw' : winner === me ? 'win' : 'loss';
}

interface MatchView {
  phase: string;
  mode: string;
  round: number;
  roundWinner: string;
  me: string;
  players: { id: string; wins: number; floorDone: boolean }[];
}

/**
 * The result of leaving before the results screen, by the server's own rule: a match
 * already decided by the round on screen keeps its result; giving up on a rival who is
 * still on their floor is a draw; otherwise leaving forfeits. Null when no match is on.
 */
export function leaveOutcome(v: MatchView): Outcome | null {
  if (!PLAYING.has(v.phase)) return null;
  if (v.phase === 'roundOver') {
    const decided = matchWinner(v.mode, v.round, v.roundWinner || null, v.players.map((p) => [p.id, p.wins] as const));
    if (decided !== undefined) return outcomeOf(decided, v.me);
  }
  const mine = v.players.find((p) => p.id === v.me);
  const rival = v.players.find((p) => p.id !== v.me);
  if (v.phase === 'floor' && mine?.floorDone === true && rival?.floorDone === false) return 'draw';
  return 'loss';
}

/** Colyseus close code for a server shutting down (a deploy restarts it). */
const SERVER_SHUTDOWN = 4001;

/** Whether leaving with this close code counts by the leave rule: a server restart is nobody's loss. */
export function countsOnLeave(closeCode: number | undefined): boolean {
  return closeCode !== SERVER_SHUTDOWN;
}
