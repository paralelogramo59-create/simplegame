import { describe, it, expect } from 'vitest';
import { rotates, shotFrame, shotLook, SHOT_LOOK } from '../src/shots';

describe('shotLook', () => {
  it('is the default orb without any shot-changing item', () => {
    expect(shotLook([])).toBe('default');
    expect(shotLook(['cafe', 'bota'])).toBe('default');
  });
  it('takes the look of the shot-changing item', () => {
    expect(shotLook(['cafe', 'agulha'])).toBe('tooth');
    expect(shotLook(['agulha', 'cafe'])).toBe('tooth');
  });
  it('lets the last shot-changing item win', () => {
    expect(shotLook(['agulha', 'teleguiado'])).toBe('eye');
    expect(shotLook(['teleguiado', 'agulha'])).toBe('tooth');
  });
  it('has a look for each of the nine shot-changing items', () => {
    expect(SHOT_LOOK).toEqual({
      pimenta: 'sauce', estilingue: 'pebble', trevo: 'grape', agulha: 'tooth', bigorna: 'brick',
      lupa: 'marble', ricochete: 'gum', teleguiado: 'eye', arco: 'skewer',
    });
  });
});

describe('shot frames', () => {
  it('names each look in the atlas', () => {
    expect(shotFrame('tooth')).toBe('shot_tooth');
    expect(shotFrame('enemy')).toBe('shot_enemy');
  });
  it('turns long shots to face where they fly, not round ones', () => {
    expect(rotates('tooth')).toBe(true);
    expect(rotates('skewer')).toBe(true);
    expect(rotates('grape')).toBe(false);
    expect(rotates('default')).toBe(false);
  });
});
