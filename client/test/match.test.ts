import { describe, it, expect } from 'vitest';
import { VERSION_MISMATCH } from '@simplegame/shared';
import { buildLine, rivalProgressLine, scoreLine, roomScoreLine, roundTitle, joinErrorNotice, floorDoneResendDue, reasonLine, createTapConfirm } from '../src/match';

describe('scoreLine', () => {
  it('shows round and score only in best of 3', () => {
    expect(scoreLine('bo3', 2, 1, 0)).toBe('Rodada 2 · 1 x 0');
    expect(scoreLine('single', 1, 0, 0)).toBe('');
  });
});

describe('buildLine', () => {
  it('names the items, or says there are none', () => {
    expect(buildLine(['cafe', 'lupa'])).toBe('Café Coado na Meia, Bola de Gude Gigante');
    expect(buildLine([])).toBe('Sem itens');
  });
  it('keeps an unknown id rather than failing', () => {
    expect(buildLine(['cafe', 'mistério'])).toBe('Café Coado na Meia, mistério');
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

describe('floorDoneResendDue', () => {
  const base = { phase: 'floor', doneSeed: 7, seed: 7, serverDone: false, now: 10_000, lastSent: 6_000 };
  it('re-sends while the server has not recorded the floor, at most every 3 s', () => {
    expect(floorDoneResendDue(base)).toBe(true);
    expect(floorDoneResendDue({ ...base, lastSent: 8_000 })).toBe(false);
  });
  it('stops once the server has it, or the round moved on', () => {
    expect(floorDoneResendDue({ ...base, serverDone: true })).toBe(false);
    expect(floorDoneResendDue({ ...base, phase: 'countdown' })).toBe(false);
    expect(floorDoneResendDue({ ...base, seed: 8 })).toBe(false);
    expect(floorDoneResendDue({ ...base, doneSeed: null })).toBe(false);
  });
});

describe('reasonLine', () => {
  it('names who left, whether the match was won or drawn', () => {
    expect(reasonLine('saiu', true, true)).toBe('O oponente saiu');
    expect(reasonLine('saiu', false, true)).toBe('O oponente saiu');
    expect(reasonLine('saiu', false, false)).toBe('Você saiu');
    expect(reasonLine('conexao', true, true)).toBe('O oponente perdeu a conexão');
    expect(reasonLine('conexao', false, false)).toBe('Você perdeu a conexão');
  });
  it('explains idle forfeits and says nothing for a knockout', () => {
    expect(reasonLine('inativo', true, false)).toBe('Oponente inativo');
    expect(reasonLine('inativo', false, false)).toBe('Você ficou inativo');
    expect(reasonLine('ko', true, false)).toBe('');
  });
});

describe('createTapConfirm', () => {
  it('needs a second tap within the window', () => {
    const tap = createTapConfirm(3000);
    expect(tap(1000)).toBe(false);
    expect(tap(2500)).toBe(true);
  });
  it('starts over when the second tap comes too late', () => {
    const tap = createTapConfirm(3000);
    expect(tap(1000)).toBe(false);
    expect(tap(5000)).toBe(false);
    expect(tap(6000)).toBe(true);
  });
});

describe('joinErrorNotice behind a proxy', () => {
  it('treats a proxy error (5xx) as the server being offline', () => {
    expect(joinErrorNotice(Object.assign(new Error('Bad Gateway'), { code: 502 }), true)).toBe('Servidor offline');
    expect(joinErrorNotice(Object.assign(new Error('Unavailable'), { code: 503 }), false)).toBe('Servidor offline');
  });
});

describe('joinErrorNotice for an old page', () => {
  it('asks to reload when the server runs another version', () => {
    const err = Object.assign(new Error('versao'), { code: VERSION_MISMATCH });
    expect(joinErrorNotice(err, true)).toBe('Nova versão do jogo. Recarregue a página.');
    expect(joinErrorNotice(err, false)).toBe('Nova versão do jogo. Recarregue a página.');
  });
});

describe('joinErrorNotice with Colyseus 0.18 matchmaking codes (520-526)', () => {
  it('says the room is full or gone when the server refused the join, not that it is offline', () => {
    expect(joinErrorNotice(Object.assign(new Error('room "x" is locked'), { code: 522 }), true)).toBe('Sala cheia ou fechada');
    expect(joinErrorNotice(Object.assign(new Error('room "x" not found'), { code: 522 }), true)).toBe('Sala cheia ou fechada');
  });
  it('says the room could not be created when the server refused that', () => {
    expect(joinErrorNotice(Object.assign(new Error('no handler'), { code: 520 }), false)).toBe('Não foi possível criar a sala');
  });
});

describe('practising', () => {
  it('only while this phone is done with this round\'s floor and the rival is not', async () => {
    const { practising } = await import('../src/match');
    expect(practising('floor', 7, 7, false)).toBe(true);
    expect(practising('floor', 7, 7, true)).toBe(false);
    expect(practising('floor', 7, null, false)).toBe(false);
    expect(practising('floor', 8, 7, false)).toBe(false);
    expect(practising('countdown', 7, 7, false)).toBe(false);
  });
});

describe('roomScoreLine', () => {
  it('shows the matches each side has won in the room, and nothing before any', () => {
    expect(roomScoreLine(0, 0)).toBe('');
    expect(roomScoreLine(2, 1)).toBe('Placar da sala: você 2 x 1');
  });
});
