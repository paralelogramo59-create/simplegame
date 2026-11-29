import { describe, it, expect } from 'vitest';
import { addResult, leaveOutcome, outcomeOf, readRecord, recordLine, saveRecord, shouldCount, type WinLoss } from '../src/record';

const store = (value: string | null) => ({ getItem: () => value });
const zero: WinLoss = { wins: 0, losses: 0, draws: 0 };

describe('reading the record', () => {
  it('starts at zero when nothing is stored', () => {
    expect(readRecord(store(null))).toEqual(zero);
    expect(readRecord(null)).toEqual(zero);
  });
  it('reads what was saved', () => {
    expect(readRecord(store('{"wins":3,"losses":2,"draws":1}'))).toEqual({ wins: 3, losses: 2, draws: 1 });
  });
  it('ignores junk', () => {
    expect(readRecord(store('not json'))).toEqual(zero);
    expect(readRecord(store('{"wins":-4,"losses":"x"}'))).toEqual(zero);
    expect(readRecord(store('{"wins":2.7,"losses":1}'))).toEqual({ wins: 2, losses: 1, draws: 0 });
  });
  it('stays at zero when the phone blocks storage', () => {
    expect(readRecord({ getItem: () => { throw new Error('SecurityError'); } })).toEqual(zero);
  });
});

describe('updating the record', () => {
  it('adds one result without touching the old record', () => {
    const r = { wins: 1, losses: 0, draws: 0 };
    expect(addResult(r, 'win')).toEqual({ wins: 2, losses: 0, draws: 0 });
    expect(addResult(r, 'loss')).toEqual({ wins: 1, losses: 1, draws: 0 });
    expect(addResult(r, 'draw')).toEqual({ wins: 1, losses: 0, draws: 1 });
    expect(r).toEqual({ wins: 1, losses: 0, draws: 0 });
  });
  it('saves it, and a blocked storage is not an error', () => {
    const saved: string[] = [];
    saveRecord({ setItem: (_k: string, v: string) => { saved.push(v); } }, { wins: 1, losses: 2, draws: 0 });
    expect(JSON.parse(saved[0])).toEqual({ wins: 1, losses: 2, draws: 0 });
    expect(() => saveRecord({ setItem: () => { throw new Error('QuotaExceeded'); } }, zero)).not.toThrow();
    expect(() => saveRecord(null, zero)).not.toThrow();
  });
});

describe('recordLine', () => {
  it('shows nothing before the first match', () => {
    expect(recordLine(zero)).toBe('');
  });
  it('shows wins and losses, and draws only when there are some', () => {
    expect(recordLine({ wins: 3, losses: 2, draws: 0 })).toBe('Vitórias 3 · Derrotas 2');
    expect(recordLine({ wins: 0, losses: 0, draws: 1 })).toBe('Vitórias 0 · Derrotas 0 · Empates 1');
  });
});

describe('counting a match once', () => {
  it('counts when the match ends, not again while its results stay on screen', () => {
    expect(shouldCount('fight', 'over')).toBe(true);
    expect(shouldCount('roundOver', 'over')).toBe(true);
    expect(shouldCount('over', 'over')).toBe(false);
    expect(shouldCount('over', 'floor')).toBe(false);
    expect(shouldCount('floor', 'countdown')).toBe(false);
  });
  it('reads the result from the winner', () => {
    expect(outcomeOf('me', 'me')).toBe('win');
    expect(outcomeOf('rival', 'me')).toBe('loss');
    expect(outcomeOf('', 'me')).toBe('draw');
  });
});

describe('leaveOutcome: leaving before the results, by the same rule as the server', () => {
  const view = (over: object) => ({
    phase: 'fight', mode: 'single', round: 1, roundWinner: '', me: 'me',
    players: [{ id: 'me', wins: 0, floorDone: true }, { id: 'rival', wins: 0, floorDone: true }],
    ...over,
  });
  it('nothing to count before the match starts or after it ended', () => {
    expect(leaveOutcome(view({ phase: 'waiting' }))).toBeNull();
    expect(leaveOutcome(view({ phase: 'over' }))).toBeNull();
  });
  it('leaving a match in progress forfeits it', () => {
    expect(leaveOutcome(view({ phase: 'fight' }))).toBe('loss');
    expect(leaveOutcome(view({ phase: 'countdown' }))).toBe('loss');
    expect(leaveOutcome(view({ phase: 'floor', players: [{ id: 'me', wins: 0, floorDone: false }, { id: 'rival', wins: 0, floorDone: true }] }))).toBe('loss');
  });
  it('giving up on a rival still on their floor is a draw', () => {
    expect(leaveOutcome(view({ phase: 'floor', players: [{ id: 'me', wins: 0, floorDone: true }, { id: 'rival', wins: 0, floorDone: false }] }))).toBe('draw');
  });
  it('leaving on the result of the deciding round keeps that result', () => {
    expect(leaveOutcome(view({ phase: 'roundOver', roundWinner: 'me', players: [{ id: 'me', wins: 1, floorDone: true }, { id: 'rival', wins: 0, floorDone: true }] }))).toBe('win');
    expect(leaveOutcome(view({ phase: 'roundOver', roundWinner: 'rival' }))).toBe('loss');
    expect(leaveOutcome(view({ phase: 'roundOver', roundWinner: '' }))).toBe('draw');
  });
  it('leaving on the result of a round that did not decide a best of 3 forfeits', () => {
    expect(leaveOutcome(view({ phase: 'roundOver', mode: 'bo3', roundWinner: 'me', players: [{ id: 'me', wins: 1, floorDone: true }, { id: 'rival', wins: 0, floorDone: true }] }))).toBe('loss');
    expect(leaveOutcome(view({ phase: 'roundOver', mode: 'bo3', round: 2, roundWinner: 'me', players: [{ id: 'me', wins: 2, floorDone: true }, { id: 'rival', wins: 0, floorDone: true }] }))).toBe('win');
  });
});

describe('countsOnLeave', () => {
  it('a server restart (a deploy) is nobody\'s loss', async () => {
    const { countsOnLeave } = await import('../src/record');
    expect(countsOnLeave(4001)).toBe(false);
  });
  it('leaving, or a connection lost for good, still counts', async () => {
    const { countsOnLeave } = await import('../src/record');
    expect(countsOnLeave(undefined)).toBe(true);
    expect(countsOnLeave(4000)).toBe(true);
    expect(countsOnLeave(4003)).toBe(true);
  });
});
