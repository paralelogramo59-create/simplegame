import { describe, it, expect } from 'vitest';
import { buildLine, rivalProgressLine, scoreLine, roundTitle, joinErrorNotice } from '../src/match';

describe('scoreLine', () => {
  it('shows round and score only in best of 3', () => {
    expect(scoreLine('bo3', 2, 1, 0)).toBe('Rodada 2 · 1 x 0');
    expect(scoreLine('single', 1, 0, 0)).toBe('');
  });
});

describe('buildLine', () => {
  it('names the items, or says there are none', () => {
    expect(buildLine(['cafe', 'lupa'])).toBe('Café, Lupa');
    expect(buildLine([])).toBe('Sem itens');
  });
  it('keeps an unknown id rather than failing', () => {
    expect(buildLine(['cafe', 'mistério'])).toBe('Café, mistério');
  });
});

describe('rivalProgressLine', () => {
  it('counts cleared rooms until the rival is done', () => {
    expect(rivalProgressLine(4, false)).toBe('Oponente: 4/9 salas');
    expect(rivalProgressLine(9, true)).toBe('Oponente terminou o andar');
  });
});

describe('roundTitle', () => {
  it('says who took the round', () => {
    expect(roundTitle('me', 'me')).toBe('Você venceu a rodada!');
    expect(roundTitle('rival', 'me')).toBe('Você perdeu a rodada');
    expect(roundTitle('', 'me')).toBe('Rodada empatada');
  });
});

describe('joinErrorNotice', () => {
  it('blames the network when the server never answered', () => {
    expect(joinErrorNotice(new TypeError('Failed to fetch'), true)).toBe('Servidor offline');
    expect(joinErrorNotice(new TypeError('Failed to fetch'), false)).toBe('Servidor offline');
  });
  it('says the room is gone when the server refused the join', () => {
    expect(joinErrorNotice(Object.assign(new Error('room is locked'), { code: 4212 }), true)).toBe('Sala cheia ou fechada');
  });
  it('says the room could not be created when the server refused that', () => {
    expect(joinErrorNotice(Object.assign(new Error('nope'), { code: 4210 }), false)).toBe('Não foi possível criar a sala');
  });
});
