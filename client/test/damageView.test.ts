import { describe, it, expect } from 'vitest';
import { bossBarFill, damageLabel, damagePopSpec, stepBossLag } from '../src/damageView';

describe('damage numbers and the boss bar', () => {
  it('shows whole damage plain and fractions with a decimal comma', () => {
    expect(damageLabel(1)).toBe('1');
    expect(damageLabel(3.0000001)).toBe('3');
    expect(damageLabel(0.5)).toBe('0,5');
    expect(damageLabel(1.3)).toBe('1,3');
  });
  it('the bar fills by health over max, never outside 0 to 1', () => {
    expect(bossBarFill(50, 100)).toBe(0.5);
    expect(bossBarFill(-3, 100)).toBe(0);
    expect(bossBarFill(150, 100)).toBe(1);
    expect(bossBarFill(10, 0)).toBe(0);
    expect(bossBarFill(NaN, 100)).toBe(0);
  });
  it('holds the trailing ghost bar briefly on damage, then smoothly catches up', () => {
    let s = { lag: 0.8, holdMs: 200, flash: 1 };
    // During hold, lag stays pinned while holdMs counts down and flash fades
    s = stepBossLag(s, 0.5, 100);
    expect(s.lag).toBe(0.8);
    expect(s.holdMs).toBe(100);
    expect(s.flash).toBeLessThan(1);
    // Finish hold, then advance: lag drains smoothly toward 0.5
    s = stepBossLag(s, 0.5, 100);
    expect(s.holdMs).toBe(0);
    for (let i = 0; i < 15; i++) s = stepBossLag(s, 0.5, 50);
    expect(s.lag).toBeCloseTo(0.5, 3);
    // Healing snaps lag back up immediately
    s = stepBossLag(s, 0.75, 16);
    expect(s.lag).toBe(0.75);
  });
  it('styles critical, boss, and normal damage pops with legible spread and scale', () => {
    const normal = damagePopSpec(3, { rand: 0.5 });
    const crit = damagePopSpec(6, { crit: true, rand: 1 });
    const boss = damagePopSpec(4, { boss: true, rand: 0 });
    expect(normal.label).toBe('3');
    expect(crit.label).toBe('6!');
    expect(crit.size).toBeGreaterThan(normal.size);
    expect(crit.popScale).toBeGreaterThan(normal.popScale);
    expect(crit.driftX).toBeGreaterThan(0);
    expect(boss.driftX).toBeLessThan(0);
  });
});
