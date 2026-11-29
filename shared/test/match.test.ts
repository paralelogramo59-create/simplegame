import { describe, it, expect } from 'vitest';
import { matchWinner, MAX_ROUNDS, WINS_NEEDED } from '../src/index';

describe('matchWinner', () => {
  it('one round: that round decides, a tie is a tie', () => {
    expect(matchWinner('single', 1, 'a', [['a', 1], ['b', 0]])).toBe('a');
    expect(matchWinner('single', 1, null, [['a', 0], ['b', 0]])).toBeNull();
  });
  it('best of 3: the first to WINS_NEEDED wins, otherwise the match goes on', () => {
    expect(WINS_NEEDED).toBe(2);
    expect(matchWinner('bo3', 1, 'a', [['a', 1], ['b', 0]])).toBeUndefined();
    expect(matchWinner('bo3', 3, 'b', [['a', 1], ['b', 2]])).toBe('b');
  });
  it('best of 3: after MAX_ROUNDS (ties count as rounds) the leader wins, or it is a tie', () => {
    expect(MAX_ROUNDS).toBe(5);
    expect(matchWinner('bo3', 4, null, [['a', 1], ['b', 1]])).toBeUndefined();
    expect(matchWinner('bo3', 5, null, [['a', 1], ['b', 1]])).toBeNull();
    expect(matchWinner('bo3', 5, null, [['a', 1], ['b', 0]])).toBe('a');
  });
});
