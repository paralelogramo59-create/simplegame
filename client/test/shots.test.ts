import { describe, it, expect } from 'vitest';
import { BULLET_LOOKS, RAMPS, isBulletLook, repaint, rotates, shotFrame, shotLook, SHOT_LOOK } from '../src/shots';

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
  it('has a look for each of the twelve shot-changing items', () => {
    expect(SHOT_LOOK).toEqual({
      pimenta: 'sauce', estilingue: 'pebble', trevo: 'grape', agulha: 'tooth', bigorna: 'brick',
      lupa: 'marble', ricochete: 'gum', teleguiado: 'eye', arco: 'skewer',
      bomba: 'firecracker', bumerangue: 'slipper', lencol: 'ghost',
    });
  });
  it('a firecracker, slipper or ghost shot keeps its own look under any later look item', () => {
    expect(shotLook(['bomba', 'pimenta'])).toBe('firecracker');
    expect(shotLook(['pimenta', 'bumerangue', 'agulha'])).toBe('slipper');
    expect(shotLook(['lencol', 'laser', 'pimenta'])).toBe('sauce');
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

describe('monster bullet colours', () => {
  const px = (...rgba: number[]) => new Uint8ClampedArray(rgba);
  it('keeps the outline, the empty pixels and every alpha as they were', () => {
    const data = px(20, 12, 15, 255, 0, 0, 0, 0, 144, 84, 125, 200);
    repaint(data, RAMPS.slime);
    expect([...data.slice(0, 8)]).toEqual([20, 12, 15, 255, 0, 0, 0, 0]);
    expect(data[11]).toBe(200);
  });
  it('paints the lightest pixels in the highlight, the middle ones in the middle and the dim ones in the shadow', () => {
    const light = px(200, 150, 230, 255), middle = px(90, 50, 85, 255), dim = px(46, 25, 40, 255);
    repaint(light, RAMPS.ember);
    repaint(middle, RAMPS.ember);
    repaint(dim, RAMPS.ember);
    expect([...light.slice(0, 3)]).toEqual([...RAMPS.ember[2]]);
    const [mr, mg, mb] = middle;
    expect(Math.abs(mr - RAMPS.ember[1][0]) + Math.abs(mg - RAMPS.ember[1][1]) + Math.abs(mb - RAMPS.ember[1][2])).toBeLessThan(60);
    expect(dim[0]).toBeLessThan(middle[0]);
    expect(dim[0]).toBeGreaterThanOrEqual(RAMPS.ember[0][0]);
  });
  it('each boss colour is a different ramp, from dark to light', () => {
    const seen = new Set<string>();
    for (const ramp of Object.values(RAMPS)) {
      seen.add(ramp[1].join());
      const light = (c: readonly number[]) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
      expect(light(ramp[0])).toBeLessThan(light(ramp[1]));
      expect(light(ramp[1])).toBeLessThan(light(ramp[2]));
    }
    expect(seen.size).toBe(Object.keys(RAMPS).length);
  });
  it('lists the glob, the dart and the six colours as the looks of a monster bullet, and no player look', () => {
    expect([...BULLET_LOOKS].sort()).toEqual(['bone', 'dart', 'ember', 'enemy', 'gold', 'ice', 'ink', 'slime']);
    expect(isBulletLook('slime')).toBe(true);
    expect(isBulletLook('default')).toBe(false);
    expect(isBulletLook('tooth')).toBe(false);
  });
});
