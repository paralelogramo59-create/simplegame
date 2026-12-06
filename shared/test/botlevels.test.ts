import { describe, it, expect } from 'vitest';
import {
  ARENAS, DEFAULT_STATS, CHARGE_TICKS, PLAYER_RADIUS, ROOM_H, ROOM_W, TILE,
  botInput, createBot, createDuel, createRng, interceptAim, stepDuel,
  type BotLevel, type DuelSim, type Input,
} from '../src/index';

const BOUNDS = { minX: TILE + PLAYER_RADIUS, maxX: ROOM_W - TILE - PLAYER_RADIUS, minY: TILE + PLAYER_RADIUS, maxY: ROOM_H - TILE - PLAYER_RADIUS };
const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };

describe('interceptAim', () => {
  it('hits a target moving at constant speed', () => {
    const from = { x: 40, y: 72 }, target = { x: 160, y: 40 }, v = { x: 0, y: 1.5 }, speed = 4;
    const aim = interceptAim(from, target, v, speed, BOUNDS);
    const t = Math.hypot(aim.x - from.x, aim.y - from.y) / speed;
    expect(Math.hypot(target.x + v.x * t - aim.x, target.y + v.y * t - aim.y)).toBeLessThan(0.01);
    expect(aim.y).toBeGreaterThan(target.y);
  });
  it('clamps to the arena', () => {
    const aim = interceptAim({ x: 40, y: 72 }, { x: 210, y: 72 }, { x: 3, y: 0 }, 4.5, BOUNDS);
    expect(aim.x).toBeLessThanOrEqual(BOUNDS.maxX);
  });
  it('solves the equal-speed case and falls back with no real solution', () => {
    const equal = interceptAim({ x: 40, y: 72 }, { x: 100, y: 72 }, { x: -2.4, y: 3.2 }, 4, BOUNDS);
    expect(equal.y).toBeGreaterThan(72);
    expect(interceptAim({ x: 40, y: 72 }, { x: 100, y: 72 }, { x: 5, y: 0 }, 2, BOUNDS)).toEqual({ x: 100, y: 72 });
  });
  it("falls back to the target's position when the shot cannot catch it", () => {
    expect(interceptAim({ x: 40, y: 72 }, { x: 100, y: 72 }, { x: 9, y: 0 }, 2, BOUNDS)).toEqual({ x: 100, y: 72 });
  });
});

describe('level behaviours', () => {
  const duelWith = (shot: 'bullet' | 'botijao' = 'bullet'): DuelSim =>
    createDuel([{ id: 'bot', stats: { ...DEFAULT_STATS, shot } }, { id: 'p', stats: { ...DEFAULT_STATS, maxHp: 99 } }], []);

  it('Fácil pauses between bursts', () => {
    const sim = duelWith();
    const bot = createBot(3, 'facil');
    const aiming: boolean[] = [];
    for (let t = 0; t < 120; t++) {
      const i = botInput(bot, sim, 'bot');
      aiming.push(i.aimX !== 0 || i.aimY !== 0);
      stepDuel(sim, { bot: i, p: idle });
    }
    expect(aiming.filter(Boolean).length).toBeGreaterThan(40);
    expect(aiming.filter((a) => !a).length).toBeGreaterThan(40);
  });

  it('Fácil with the gas cylinder still fires a gas beam', () => {
    const sim = duelWith('botijao');
    const bot = createBot(3, 'facil');
    let fired = false;
    for (let t = 0; t < 4 * CHARGE_TICKS + 60 && !fired; t++) {
      stepDuel(sim, { bot: botInput(bot, sim, 'bot'), p: idle });
      fired = sim.beams.some((b) => b.kind === 'botijao');
    }
    expect(fired).toBe(true);
  });

  it('Difícil steps out of a shot that is about to hit', () => {
    const sim = duelWith();
    const bot = createBot(3, 'dificil');
    const me = sim.players[0];
    sim.bullets.push({ id: 900, owner: 'p', x: me.x - 40, y: me.y, vx: 140, vy: 0, ttl: 30, radius: 2, damage: 1, pierce: 0, hits: [] });
    const i = botInput(bot, sim, 'bot');
    expect(Math.abs(i.moveY)).toBeGreaterThan(0.5);
  });

  it('with the bolt Difícil stays within its reach', () => {
    const sim = createDuel([{ id: 'bot', stats: { ...DEFAULT_STATS, shot: 'raio' } }, { id: 'p', stats: { ...DEFAULT_STATS, maxHp: 99 } }], []);
    sim.players[0].x = 30;
    sim.players[1].x = 210;
    const bot = createBot(3, 'dificil');
    for (let t = 0; t < 300; t++) stepDuel(sim, { bot: botInput(bot, sim, 'bot'), p: idle });
    expect(Math.hypot(sim.players[0].x - sim.players[1].x, sim.players[0].y - sim.players[1].y)).toBeLessThan(0.6 * DEFAULT_STATS.range);
  });

  it('Difícil does not fall apart against a rival wiggling the stick every 3 to 9 ticks', () => {
    const hits = (level: BotLevel) => {
      let total = 0;
      for (let k = 0; k < 20; k++) {
        const sim = createDuel([{ id: 'bot', stats: DEFAULT_STATS }, { id: 'p', stats: { ...DEFAULT_STATS, maxHp: 999 } }], []);
        const bot = createBot(300 + k, level);
        let dir = 1, left = 5;
        for (let t = 0; t < 900; t++) {
          if (--left <= 0) { dir = -dir; left = 3 + ((t * 7 + k * 3) % 7); }
          stepDuel(sim, { bot: botInput(bot, sim, 'bot'), p: { ...idle, moveY: dir } });
        }
        total += 999 - sim.players[1].hp;
      }
      return total;
    };
    expect(hits('dificil')).toBeGreaterThan(hits('normal') * 0.5);
  }, 60000);

  it('Difícil lands more hits on a rival running across the room than Normal', () => {
    const hits = (level: BotLevel) => {
      let total = 0;
      for (let k = 0; k < 20; k++) {
        const sim = createDuel([{ id: 'bot', stats: DEFAULT_STATS }, { id: 'p', stats: { ...DEFAULT_STATS, maxHp: 999 } }], []);
        const bot = createBot(100 + k, level);
        for (let t = 0; t < 600; t++) {
          const dir = Math.floor(t / 45) % 2 === 0 ? 1 : -1;
          stepDuel(sim, { bot: botInput(bot, sim, 'bot'), p: { ...idle, moveY: dir } });
        }
        total += 999 - sim.players[1].hp;
      }
      return total;
    };
    expect(hits('dificil')).toBeGreaterThan(hits('normal'));
  });
});

/** Bot of `a` against bot of `b` on all arenas, sides alternating; share of decided duels `a` won. */
function versus(a: BotLevel, b: BotLevel, n: number): number {
  let won = 0, decided = 0;
  for (let i = 0; i < n; i++) {
    const swap = i % 2 === 1;
    const sim = createDuel([{ id: 'a', stats: DEFAULT_STATS }, { id: 'b', stats: DEFAULT_STATS }], ARENAS[i % ARENAS.length]);
    const bots = { a: createBot(1000 + i, swap ? b : a), b: createBot(5000 + i, swap ? a : b) };
    for (let t = 0; t < 2700 && !sim.over; t++) stepDuel(sim, { a: botInput(bots.a, sim, 'a'), b: botInput(bots.b, sim, 'b') });
    if (sim.winner) {
      decided++;
      if ((sim.winner === 'a') !== swap) won++;
    }
  }
  return won / Math.max(1, decided);
}

/**
 * A scripted player that circles the bot at a fixed radius and shoots where it will be: it
 * sees the bot 6 ticks late, leads it with interceptAim and is off by up to 0.1 rad.
 */
function strafer(sim: DuelSim, tick: number, seen: { x: number; y: number }[], rng: () => number): Input {
  const bot = sim.players[0], me = sim.players[1];
  seen.push({ x: bot.x, y: bot.y });
  if (seen.length > 7) seen.shift();
  const angle = tick * 0.06;
  const wx = bot.x + 70 * Math.cos(angle), wy = bot.y + 70 * Math.sin(angle);
  const dx = wx - me.x, dy = wy - me.y, d = Math.hypot(dx, dy) || 1;
  const old = seen[0], next = seen[Math.min(1, seen.length - 1)];
  const lead = interceptAim(me, old, { x: next.x - old.x, y: next.y - old.y }, DEFAULT_STATS.shotSpeed / 30, BOUNDS);
  const aim = Math.atan2(lead.y - me.y, lead.x - me.x) + (rng() * 2 - 1) * 0.1;
  return { moveX: dx / d, moveY: dy / d, aimX: Math.cos(aim), aimY: Math.sin(aim) };
}
function strafeDuels(level: BotLevel, n: number): number {
  let won = 0, decided = 0;
  for (let i = 0; i < n; i++) {
    const sim = createDuel([{ id: 'bot', stats: DEFAULT_STATS }, { id: 'p', stats: DEFAULT_STATS }], ARENAS[0]);
    const bot = createBot(2000 + i, level);
    const seen: { x: number; y: number }[] = [];
    const rng = createRng(777 + i);
    for (let t = 0; t < 2700 && !sim.over; t++) stepDuel(sim, { bot: botInput(bot, sim, 'bot'), p: strafer(sim, t, seen, rng) });
    if (sim.winner) {
      decided++;
      if (sim.winner === 'p') won++;
    }
  }
  return won / Math.max(1, decided);
}

describe('the three levels against each other', () => {
  it('Difícil beats Normal at least 65%', () => {
    const rate = versus('dificil', 'normal', 160);
    expect(rate).toBeGreaterThanOrEqual(0.65);
  }, 120000);
  it('Normal beats Fácil at least 65%', () => {
    const rate = versus('normal', 'facil', 160);
    expect(rate).toBeGreaterThanOrEqual(0.65);
  }, 120000);
  it('a circle-strafer that leads its shots beats Normal and loses to Difícil', () => {
    const vsNormal = strafeDuels('normal', 80), vsHard = strafeDuels('dificil', 80);
    expect(vsNormal).toBeGreaterThan(0.7);
    expect(vsHard).toBeLessThan(0.5);
  }, 120000);
});
