import { describe, it, expect } from 'vitest';
import { BOSS_KINDS } from '@simplegame/shared';
import { BOSS_NAME, WINDUP_PHASE } from '../src/names';

describe('boss names', () => {
  it('every boss has a pt-BR name', () => {
    for (const kind of BOSS_KINDS) expect(BOSS_NAME[kind], kind).toMatch(/\S/);
    expect(BOSS_NAME.necroBoss).toBe('Necromante Supremo');
    expect(BOSS_NAME.queenSlug).toBe('Rainha Lesma');
    expect(BOSS_NAME.chortBoss).toBe('Capetão');
  });
  it('no boss has a wind-up phase: a boss shows its warning in its own `tele`', () => {
    for (const kind of BOSS_KINDS) expect(WINDUP_PHASE[kind], kind).toBeUndefined();
  });
});
