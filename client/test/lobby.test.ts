import { describe, it, expect } from 'vitest';
import { openRooms, roomLabel, makeNickname, NICKNAMES } from '../src/lobby';

const room = (roomId: string, over: Record<string, unknown> = {}) =>
  ({ name: 'duel', roomId, clients: 1, maxClients: 2, metadata: { host: 'Ana', mode: 'single' }, ...over });

describe('openRooms', () => {
  it('keeps only joinable duel rooms, fullest first then by id', () => {
    const list = [
      room('c'),
      room('a'),
      room('full', { clients: 2 }),
      room('locked', { locked: true }),
      room('other', { name: 'lobby' }),
      room('empty', { clients: 0 }),
    ];
    expect(openRooms(list).map((r) => r.roomId)).toEqual(['a', 'c', 'empty']);
  });
});

describe('roomLabel', () => {
  it('names the host and the mode', () => {
    expect(roomLabel(room('x', { metadata: { host: 'Ana', mode: 'bo3' } }))).toBe('Sala de Ana · Melhor de 3');
    expect(roomLabel(room('x'))).toBe('Sala de Ana · 1 rodada');
  });
  it('falls back when metadata is missing', () => {
    expect(roomLabel(room('x', { metadata: undefined }))).toBe('Sala de Jogador · 1 rodada');
  });
});

describe('makeNickname', () => {
  it('is a cute name and a two-digit number, the same for the same randoms', () => {
    const seq = (vals: number[]) => { let i = 0; return () => vals[i++ % vals.length]; };
    expect(makeNickname(seq([0, 0]))).toBe(`${NICKNAMES[0]} 10`);
    expect(makeNickname(seq([0.999, 0.999]))).toBe(`${NICKNAMES[NICKNAMES.length - 1]} 99`);
    expect(makeNickname(seq([0.5, 0.3]))).toBe(makeNickname(seq([0.5, 0.3])));
  });
});
