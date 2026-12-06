import { describe, it, expect } from 'vitest';
import { LEVEL_LABEL, readBotLevel, saveBotLevel } from '../src/botLevel';

const fake = (initial?: string) => {
  const data: Record<string, string> = initial === undefined ? {} : { 'simplegame.botLevel': initial };
  return {
    data,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => { data[k] = v; },
  };
};

describe('the remembered computer level', () => {
  it('is Normal by default', () => {
    expect(readBotLevel(fake())).toBe('normal');
    expect(readBotLevel(null)).toBe('normal');
  });
  it('reads a saved level', () => {
    expect(readBotLevel(fake('dificil'))).toBe('dificil');
    expect(readBotLevel(fake('facil'))).toBe('facil');
  });
  it('ignores junk', () => {
    expect(readBotLevel(fake('impossivel'))).toBe('normal');
    expect(readBotLevel(fake(''))).toBe('normal');
  });
  it('survives a storage that throws', () => {
    const bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(readBotLevel(bad)).toBe('normal');
    expect(() => saveBotLevel(bad, 'dificil')).not.toThrow();
  });
  it('saves', () => {
    const s = fake();
    saveBotLevel(s, 'facil');
    expect(readBotLevel(s)).toBe('facil');
  });
  it('has a pt-BR label for each level', () => {
    expect(LEVEL_LABEL).toEqual({ facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' });
  });
});
