import { describe, it, expect } from 'vitest';
import {
  ARENAS, createBot, botInput, botBuild, createDuel, stepDuel, validateBuild, DEFAULT_STATS,
  type DuelSim, type Input,
} from '../src/index';

const duelOn = (arena = ARENAS[0]): DuelSim =>
  createDuel([{ id: 'bot', stats: DEFAULT_STATS }, { id: 'target', stats: DEFAULT_STATS }], arena);
const fight = (sim: DuelSim, ticks: number, seed = 1, rivalBotSeed?: number) => {
  const bot = createBot(seed);
  const rival = rivalBotSeed === undefined ? null : createBot(rivalBotSeed);
  for (let t = 0; t < ticks && !sim.over; t++) {
    const inputs: Record<string, Input | undefined> = { bot: botInput(bot, sim, 'bot'), target: rival ? botInput(rival, sim, 'target') : undefined };
    stepDuel(sim, inputs);
  }
};

describe('the computer opponent', () => {
  it('plays the same way for the same seed', () => {
    const a = duelOn(), b = duelOn();
    const ba = createBot(5), bb = createBot(5);
    for (let t = 0; t < 100; t++) {
      expect(botInput(ba, a, 'bot')).toEqual(botInput(bb, b, 'bot'));
      stepDuel(a, { bot: botInput(createBot(1), a, 'bot') });
      stepDuel(b, { bot: botInput(createBot(1), b, 'bot') });
    }
  });
  it('hits a target standing in the open', () => {
    const sim = duelOn();
    fight(sim, 600);
    expect(sim.players[1].hp).toBeLessThan(6);
  });
  it('gets around the pillars of every arena to hit a target behind them', () => {
    for (const arena of ARENAS) {
      const sim = duelOn(arena);
      fight(sim, 600, 3);
      expect(sim.players[1].hp, `arena with ${arena.length} pillars`).toBeLessThan(6);
    }
  });
  it('two computer opponents win about as often as each other', () => {
    let first = 0, decided = 0;
    for (let i = 0; i < 200; i++) {
      const sim = duelOn(ARENAS[i % ARENAS.length]);
      fight(sim, 2700, 1000 + i, 5000 + i);
      if (sim.winner) {
        decided++;
        if (sim.winner === 'bot') first++;
      }
    }
    expect(decided).toBeGreaterThan(150);
    expect(first / decided).toBeGreaterThan(0.35);
    expect(first / decided).toBeLessThan(0.65);
  });
  it('builds with one to three items that its floor really offers', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const build = botBuild(seed);
      expect(build.length >= 1 && build.length <= 3).toBe(true);
      expect(validateBuild(seed, build)).toEqual(build);
    }
  });
});

describe('bot levels', () => {
  it('Normal plays exactly as before', async () => {
    const fixture = (await import('./fixtures/bot-normal.json')).default as Input[];
    // The fixture was recorded with the old shot range.
    const old = { ...DEFAULT_STATS, range: 90 };
    const sim = createDuel([{ id: 'bot', stats: old }, { id: 'p', stats: { ...old, maxHp: 99 } }], ARENAS[1]);
    const bot = createBot(5, 'normal');
    expect(bot.level).toBe('normal');
    for (let t = 0; t < 300; t++) {
      const a = (t / 30) * 1.3;
      const rival: Input = { moveX: Math.cos(a), moveY: Math.sin(a), aimX: t % 40 < 20 ? 1 : 0, aimY: 0 };
      const input = botInput(bot, sim, 'bot');
      const got = { moveX: +input.moveX.toFixed(9), moveY: +input.moveY.toFixed(9), aimX: +input.aimX.toFixed(9), aimY: +input.aimY.toFixed(9) };
      expect(got, `tick ${t}`).toEqual(fixture[t]);
      stepDuel(sim, { bot: input, p: rival });
    }
  });
});
