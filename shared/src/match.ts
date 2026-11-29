/** Best of 3: wins that take the match. */
export const WINS_NEEDED = 2;
/** Best of 3: rounds played at most (tied rounds count, so this is more than 3). */
export const MAX_ROUNDS = 5;

/**
 * After a round is scored: the match winner if that round decided the match (null for a
 * tie), or undefined while the match goes on. `wins` already includes this round.
 */
export function matchWinner(
  mode: string,
  round: number,
  roundWinner: string | null,
  wins: ReadonlyArray<readonly [string, number]>,
): string | null | undefined {
  if (mode !== 'bo3') return roundWinner;
  const champion = wins.find(([, w]) => w >= WINS_NEEDED);
  if (champion) return champion[0];
  if (round < MAX_ROUNDS) return undefined;
  const [x, y] = wins;
  return x[1] === y[1] ? null : x[1] > y[1] ? x[0] : y[0];
}
