import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  ARENAS, createBot, botInput, createDuel, stepDuel, createFloor, stepFloor, enterRoom, createRng, duelStats, isBoss,
  type Bot, type BotLevel, type DuelSim, type FloorState, type Input, type ItemId, type RoomState,
} from '../src/index';

/**
 * Golden runs: seeded floors and duels played by scripted inputs with the ORIGINAL 30 items
 * (pinned here, so adding items never changes them), fingerprinted every 150 ticks.
 * A refactor that must not change behaviour keeps these hashes. Re-record deliberately with
 * UPDATE_GOLDEN=<normal|boss|duel|all> npx vitest run golden.
 */
const ORIGINAL: ItemId[] = [
  'cafe', 'bota', 'luneta', 'pimenta', 'coracao', 'estilingue', 'trevo', 'agulha', 'bigorna', 'lupa', 'ricochete',
  'teleguiado', 'escudo', 'vampiro', 'martelo', 'arco', 'pocaoAzul', 'pocaoVerde', 'estilhaco', 'cebola', 'boldo',
  'coroa', 'estrela', 'relogio',
];
const SHOTS: ItemId[] = ['laser', 'raio', 'bomba', 'bumerangue', 'botijao', 'lencol'];

const FILE = new URL('./fixtures/golden.json', import.meta.url);
const read = (): Record<string, Record<string, string[]>> => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {});
const wants = (part: string) => [part, 'all'].includes(process.env.UPDATE_GOLDEN ?? '');

const r = (n: number) => Math.round(n * 1e4) / 1e4;
const hash = (v: unknown): string => {
  let h = 0x811c9dc5;
  for (const ch of JSON.stringify(v)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16);
};

const buildFor = (seed: number): ItemId[] => {
  const rng = createRng(seed * 7919 + 13);
  const pool = [...ORIGINAL];
  const items: ItemId[] = [];
  const n = 2 + Math.floor(rng() * 5);
  for (let i = 0; i < n; i++) items.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  if (seed % 2 === 0) items.push(SHOTS[(seed / 2) % SHOTS.length]);
  return items;
};

const fpRoom = (room: RoomState) => ({
  t: room.tick,
  p: [r(room.player.x), r(room.player.y), room.player.hp, room.player.invuln, room.player.fireCooldown, room.player.shield ?? null],
  e: room.enemies.map((e) => [e.id, e.kind, r(e.x), r(e.y), e.hp]),
  b: room.bullets.map((b) => [r(b.x), r(b.y), b.kind ?? null]),
  eb: room.enemyBullets.map((b) => [r(b.x), r(b.y)]),
  hz: room.hazards.map((h) => [h.kind, r(h.x), r(h.y), h.warn, h.ttl]),
  pk: room.pickups.map((p) => [p.kind, p.item ?? null]),
  bm: room.beams.length,
  cl: room.cleared,
});

/** Strafes around the nearest enemy and shoots at it. */
const policy = (room: RoomState, t: number): Input => {
  const p = room.player;
  let near = room.enemies[0];
  for (const e of room.enemies) if (Math.hypot(e.x - p.x, e.y - p.y) < Math.hypot(near.x - p.x, near.y - p.y)) near = e;
  if (!near) return { moveX: Math.sin(t / 30), moveY: Math.cos(t / 23), aimX: 0, aimY: 0 };
  const dx = near.x - p.x, dy = near.y - p.y, d = Math.hypot(dx, dy) || 1;
  const side = Math.sin(t / 40) > 0 ? 1 : -1;
  const pull = d > 60 ? 0.6 : d < 35 ? -0.8 : 0;
  return { moveX: (-dy / d) * side + (dx / d) * pull, moveY: (dx / d) * side + (dy / d) * pull, aimX: dx, aimY: dy };
};

/** What the scripted runs did, so a run that does nothing cannot pass for coverage. */
const seen = { kills: 0, hurt: 0, ended: 0, bossHit: 0 };

const floorRun = (seed: number, boss: boolean): string[] => {
  const f: FloorState = createFloor(seed);
  const items = buildFor(seed);
  f.items = items;
  f.stats = duelStats(seed, items);
  const rooms = f.layout.rooms
    .filter((rm) => (boss ? isBoss(rm.spawns[0]?.kind ?? 'chaser') : rm.kind === 'normal'))
    .slice(0, boss ? 1 : 3);
  const out: string[] = [];
  for (const rm of rooms) {
    enterRoom(f, rm.id, 'left');
    f.room.player.hp = f.stats.maxHp;
    const before = f.room.enemies.length, hpBefore = f.room.enemies.reduce((n, e) => n + e.hp, 0);
    for (let t = 0; t < 600; t++) {
      stepFloor(f, policy(f.room, t));
      if (t % 150 === 149) out.push(hash(fpRoom(f.room)));
    }
    if (boss) seen.bossHit += hpBefore - f.room.enemies.reduce((n, e) => n + e.hp, 0);
    else seen.kills += before - f.room.enemies.length;
    seen.hurt += f.stats.maxHp - f.room.player.hp;
  }
  return out;
};

const duelRun = (seed: number): string[] => {
  const levels: BotLevel[] = ['facil', 'normal', 'dificil'];
  const ids = ['a', 'b'];
  const sim: DuelSim = createDuel(ids.map((id, i) => ({ id, stats: duelStats(seed, buildFor(seed * 2 + i)) })), ARENAS[seed % ARENAS.length]);
  const bots: Bot[] = ids.map((_, i) => createBot(seed * 31 + i, levels[(seed + i) % 3]));
  const out: string[] = [];
  for (let t = 0; t < 900 && !sim.over; t++) {
    stepDuel(sim, Object.fromEntries(ids.map((id, i) => [id, botInput(bots[i], sim, id)])));
    if (sim.over) seen.ended++;
    if (t % 150 === 149 || sim.over) {
      out.push(hash({
        t: sim.tick, over: sim.over, win: sim.winner,
        pl: sim.players.map((p) => [r(p.x), r(p.y), p.hp, p.invuln, p.fireCooldown, p.shield ?? null, p.charge ?? 0]),
        b: sim.bullets.map((b) => [r(b.x), r(b.y), b.owner, b.kind ?? null]),
        bm: sim.beams.length,
      }));
    }
  }
  return out;
};

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const parts: Record<string, (seed: number) => string[]> = {
  normal: (s) => floorRun(s, false),
  boss: (s) => floorRun(s, true),
  duel: duelRun,
};

describe('golden runs (the first thirty items, as refined)', () => {
  for (const [part, run] of Object.entries(parts)) {
    it(`${part} runs keep their exact behaviour`, () => {
      const got = Object.fromEntries(SEEDS.map((s) => [String(s), run(s)]));
      // The runs must really fight, or the hashes prove nothing.
      if (part === 'normal') expect(seen.kills).toBeGreaterThan(10);
      if (part === 'boss') expect(seen.bossHit).toBeGreaterThan(50);
      if (part === 'duel') expect(seen.ended).toBeGreaterThan(2);
      if (wants(part)) {
        const all = read();
        all[part] = got;
        writeFileSync(FILE, JSON.stringify(all, null, 1) + '\n');
        return;
      }
      expect(got).toEqual(read()[part]);
    });
  }
});
