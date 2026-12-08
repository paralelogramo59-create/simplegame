import { describe, it, expect } from 'vitest';
import {
  DEFAULT_STATS, prepareHit, tickFx, BURN_TICKS, BURN_EVERY, BURN_DAMAGE, POISON_MAX, REACTION, REACT_COOLDOWN, FREEZE_TICKS, THAW_TICKS,
  type Fx, type SimEvent, type Stats,
} from '../src/index';

const AT = { x: 10, y: 20 };
const build = (els: Partial<Stats>): Stats => ({ ...DEFAULT_STATS, ...els });
/** Hits a fresh body once with this build and returns what came of it. */
const hit = (els: Partial<Stats>, fx: Fx = {}, dmg = 1, extra = {}, opts = {}) => {
  const events: SimEvent[] = [];
  const p = prepareHit(AT, fx, dmg, build(els), extra, { events, ...opts });
  p.commit();
  return { dmg: p.damage, fx, events };
};

describe('a hit with no element on a clean body', () => {
  it('changes nothing', () => {
    const fx: Fx = {};
    const out = hit({}, fx, 1.7);
    expect(out.dmg).toBe(1.7);
    expect(fx).toEqual({});
    expect(out.events).toEqual([]);
  });
});

describe('statuses', () => {
  it('fire burns for a while and a longer burn with a stronger element', () => {
    expect(hit({ fire: 1 }).fx.burn).toBe(BURN_TICKS);
    expect(hit({ fire: 3 }).fx.burn).toBe(BURN_TICKS + 60);
  });
  it('poison stacks up to a limit', () => {
    const fx: Fx = {};
    for (let i = 0; i < 9; i++) hit({ poison: 1 }, fx);
    expect(fx.poisonN).toBe(POISON_MAX);
  });
  it('ice slows, and the third hit freezes (not a boss)', () => {
    const fx: Fx = {};
    hit({ ice: 1 }, fx);
    hit({ ice: 1 }, fx);
    expect(fx.frozen ?? 0).toBe(0);
    hit({ ice: 1 }, fx);
    expect(fx.frozen).toBe(FREEZE_TICKS);
    const boss: Fx = {};
    for (let i = 0; i < 3; i++) hit({ ice: 1 }, boss, 1, {}, { boss: true });
    expect(boss.frozen ?? 0).toBe(0);
  });
  it('a mark makes every hit hurt 30% more', () => {
    expect(hit({}, { mark: 10 }).dmg).toBeCloseTo(1.3);
  });
  it('fear works on the floor only, and not on bosses', () => {
    expect(hit({ fear: 1 }).fx.fear).toBeGreaterThan(0);
    expect(hit({ fear: 1 }, {}, 1, {}, { duel: true }).fx.fear ?? 0).toBe(0);
    expect(hit({ fear: 1 }, {}, 1, {}, { boss: true }).fx.fear ?? 0).toBe(0);
  });
  it('burn and poison hurt over time and every status runs out', () => {
    const fx: Fx = {};
    hit({ fire: 1, poison: 1 }, fx);
    let total = 0;
    for (let i = 0; i < 200; i++) tickFx(fx, (d) => { total += d; });
    expect(total).toBeGreaterThan((BURN_TICKS / BURN_EVERY) * BURN_DAMAGE - 1e-9);
    expect(fx.burn).toBe(0);
    expect(fx.poison).toBe(0);
    expect(fx.poisonN).toBe(0);
  });
});

describe('reactions', () => {
  const named = (events: SimEvent[]) => events.flatMap((e) => (e.t === 'react' ? [e.name] : []));
  it('wet then shock: Curto-Circuito, big damage and a stun', () => {
    const out = hit({ shock: 1 }, { wet: 50 });
    expect(named(out.events)).toEqual([REACTION.shortCircuit]);
    expect(out.dmg).toBeCloseTo(2.5);
    expect(out.fx.frozen).toBeGreaterThan(0);
    expect(out.fx.wet).toBe(0);
  });
  it('a build with wet and shock does it in a single hit', () => {
    expect(named(hit({ shock: 1, wet: 1 }).events)).toEqual([REACTION.shortCircuit]);
  });
  it('wet then ice: Congelou Geral freezes at once', () => {
    const out = hit({ ice: 1 }, { wet: 50 });
    expect(named(out.events)).toEqual([REACTION.deepFreeze]);
    expect(out.fx.frozen).toBeGreaterThan(FREEZE_TICKS - 1);
  });
  it('oil then fire: Combustão, a hotter burn', () => {
    const out = hit({ fire: 1 }, { oil: 50 });
    expect(named(out.events)).toEqual([REACTION.combustion]);
    expect(out.dmg).toBeCloseTo(1.5);
    expect(out.fx.burn).toBe(BURN_TICKS * 2);
    expect(out.fx.blaze).toBe(true);
    let total = 0;
    tickFx(out.fx, (d) => { total += d; });
    expect(total).toBeCloseTo(BURN_DAMAGE * 3);
  });
  it('oil then shock: Faísca lights it', () => {
    const out = hit({ shock: 1 }, { oil: 50 });
    expect(named(out.events)).toEqual([REACTION.spark]);
    expect(out.fx.burn).toBeGreaterThan(0);
  });
  it('fire and poison: Fumaça Tóxica, extra damage and a scare', () => {
    const out = hit({ fire: 1, poison: 1 });
    expect(named(out.events)).toEqual([REACTION.toxicSmoke]);
    expect(out.dmg).toBeCloseTo(2);
    expect(out.fx.fear).toBeGreaterThan(0);
  });
  it('wet and fire work against each other (Chuá): no burn', () => {
    const a = hit({ fire: 1 }, { wet: 50 });
    expect(named(a.events)).toEqual([REACTION.hiss]);
    expect(a.fx.burn ?? 0).toBe(0);
    const b = hit({ fire: 1, wet: 1 });
    expect(b.fx.burn ?? 0).toBe(0);
    const c = hit({ wet: 1 }, { burn: 40 });
    expect(c.fx.burn).toBe(0);
  });
  it('oil and water cancel (Água e Óleo)', () => {
    const out = hit({ oil: 1 }, { wet: 50 });
    expect(named(out.events)).toEqual([REACTION.oilWater]);
    expect(out.fx.wet).toBe(0);
    expect(out.fx.oil ?? 0).toBe(0);
  });
  it('fire and ice cancel (Choque Térmico)', () => {
    const out = hit({ fire: 1 }, { ice: 50, frozen: 20 });
    expect(named(out.events)).toEqual([REACTION.thermalShock]);
    expect(out.fx.ice).toBe(0);
    expect(out.fx.frozen).toBe(0);
    expect(out.fx.burn ?? 0).toBe(0);
  });
  it('a heavy hit or a blast on a frozen body: Estilhaçou', () => {
    expect(hit({}, { frozen: 20 }, 1, { via: 'blast' }).dmg).toBeCloseTo(2);
    expect(hit({}, { frozen: 20 }, 3).dmg).toBeCloseTo(6);
    expect(hit({}, { frozen: 20 }, 1).dmg).toBeCloseTo(1);
  });
  it('a crit on a marked body: Na Mosca', () => {
    const out = hit({}, { mark: 50 }, 2, { crit: true });
    expect(named(out.events)).toEqual([REACTION.bullseye]);
    expect(out.dmg).toBeCloseTo(2 * 1.3 * 1.5);
  });
  it('a body reacts at most once per cooldown', () => {
    const fx: Fx = { wet: 100 };
    expect(hit({ shock: 1 }, fx).dmg).toBeCloseTo(2.5);
    fx.wet = 100;
    expect(fx.react).toBe(REACT_COOLDOWN);
    expect(hit({ shock: 1 }, fx).dmg).toBeCloseTo(1);
    for (let i = 0; i < REACT_COOLDOWN; i++) tickFx(fx, () => {});
    fx.wet = 100;
    expect(hit({ shock: 1 }, fx).dmg).toBeCloseTo(2.5);
  });
  it('a bolt carries shock of its own', () => {
    expect(hit({}, { wet: 50 }, 1, { el: 'shock' }).dmg).toBeCloseTo(2.5);
  });
});

describe('thawing', () => {
  const frozen = (): Fx => ({ frozen: 2 });
  it('a body that has just thawed cannot be frozen again until THAW_TICKS have passed', () => {
    const fx = frozen();
    tickFx(fx, () => {});
    tickFx(fx, () => {});
    expect(fx.frozen).toBe(0);
    expect(fx.thaw).toBe(THAW_TICKS);
    // Wet plus ice would freeze it on the spot, but it has only just thawed.
    hit({ ice: 1, wet: 1 }, fx);
    expect(fx.frozen ?? 0).toBe(0);
    for (let i = 0; i < THAW_TICKS; i++) tickFx(fx, () => {});
    expect(fx.thaw).toBe(0);
    hit({ ice: 1, wet: 1 }, fx);
    expect(fx.frozen).toBeGreaterThan(0);
  });
  it('freezing one that is still frozen does not start the thaw clock', () => {
    const fx: Fx = { frozen: 30 };
    tickFx(fx, () => {});
    expect(fx.thaw ?? 0).toBe(0);
  });
});
