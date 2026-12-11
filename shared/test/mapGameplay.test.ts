import { describe, it, expect } from 'vitest';
import {
  AMBUSH_COINS, ARMOR_MAX, BARREL_HP, CLEAR_SPEED_BOOST, DART_ENEMY_DAMAGE, DEFAULT_STATS, DT,
  ELITE_HP_SCALE, ENEMY, ENEMY_SPIKE_DAMAGE, LAYOUTS, RUNE_COOLDOWN, TILE, TOTEM_HP, TOTEM_REDUCE,
  TURRET_PERIOD, WAVE_WARN, WEB_SLOW,
  createFloor, createRoom, enterRoom, generateFloor, spawnEnemy, step, stepFloor,
  type Block, type Input, type Phase, type RoomState, type Stats,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const right: Input = { ...idle, moveX: 1 };
const aimRight: Input = { ...idle, aimX: 1 };

function testRoom(blocks: Block[], tick = 0): RoomState {
  const s = createRoom(1, DEFAULT_STATS);
  s.enemies = [];
  s.blocks = blocks.map((b) => ({ ...b }));
  s.tick = tick;
  s.events = [];
  return s;
}

describe('Pillar 1 — Interactive Room Terrain', () => {
  it('shoving a ground enemy onto active spikes hurts it; non-shoved chasers are unaffected', () => {
    const s = testRoom([{ col: 9, row: 4, kind: 'spikes' }]);
    const e = spawnEnemy(s, 'chaser', 9 * TILE + 8, 4 * TILE + 8);
    e.hp = 10;
    // Standing on spikes without knockback or fear deals no spike damage.
    step(s, idle, DEFAULT_STATS);
    expect(e.hp).toBe(10);
    // Shoved onto spikes deals ENEMY_SPIKE_DAMAGE and sets cooldown.
    e.kx = 2;
    step(s, idle, DEFAULT_STATS);
    expect(e.hp).toBe(10 - ENEMY_SPIKE_DAMAGE);
    expect(s.events?.some((ev) => ev.t === 'proc' && ev.name === 'Espeto!')).toBe(true);
    // Cooldown prevents instant double-hit on the next tick.
    e.kx = 2;
    step(s, idle, DEFAULT_STATS);
    expect(e.hp).toBe(10 - ENEMY_SPIKE_DAMAGE);
  });

  it('frightened ground enemies running onto spikes take spike damage', () => {
    const s = testRoom([{ col: 9, row: 4, kind: 'spikes' }]);
    const e = spawnEnemy(s, 'chaser', 9 * TILE + 8, 4 * TILE + 8);
    e.hp = 10;
    e.fx = { fear: 40 };
    step(s, idle, DEFAULT_STATS);
    expect(e.hp).toBe(10 - ENEMY_SPIKE_DAMAGE);
  });

  it('shoving a ground non-boss monster hard over a pit kills it; flyers and bosses survive', () => {
    const s = testRoom([{ col: 9, row: 4, kind: 'pit' }]);
    const walker = spawnEnemy(s, 'chaser', 8 * TILE + 12, 4 * TILE + 8);
    walker.kx = 5;
    step(s, idle, DEFAULT_STATS);
    expect(s.enemies.find((x) => x.id === walker.id)).toBeUndefined();
    expect(s.events?.some((ev) => ev.t === 'proc' && ev.name === 'No Buraco!')).toBe(true);

    // Bats fly safely over pits even when shoved.
    const s2 = testRoom([{ col: 9, row: 4, kind: 'pit' }]);
    const bat = spawnEnemy(s2, 'bat', 8 * TILE + 12, 4 * TILE + 8);
    bat.kx = 5;
    step(s2, idle, DEFAULT_STATS);
    expect(s2.enemies.find((x) => x.id === bat.id)).toBeDefined();
  });

  it('water wets ground enemies and feeds elemental reactions (shock -> Curto-Circuito)', () => {
    const s = testRoom([{ col: 9, row: 4, kind: 'water' }]);
    const e = spawnEnemy(s, 'shooter', 9 * TILE + 8, 4 * TILE + 8);
    e.hp = 20;
    step(s, idle, DEFAULT_STATS);
    expect(e.fx?.wet).toBeGreaterThan(0);
    const shockStats: Stats = { ...DEFAULT_STATS, shock: 1 };
    for (let t = 0; t < 25; t++) step(s, t === 0 ? aimRight : idle, shockStats);
    expect(s.events?.some((ev) => ev.t === 'react' && ev.name === 'Curto-Circuito')).toBe(true);
  });

  it('oil oils enemies and chain-ignites into burning pools when shot with fire', () => {
    const s = testRoom([
      { col: 9, row: 4, kind: 'oil' },
      { col: 10, row: 4, kind: 'oil' },
    ]);
    const e = spawnEnemy(s, 'shooter', 10 * TILE + 8, 4 * TILE + 8);
    e.hp = 20;
    step(s, idle, DEFAULT_STATS);
    expect(e.fx?.oil).toBeGreaterThan(0);
    const fireStats: Stats = { ...DEFAULT_STATS, fire: 1 };
    for (let t = 0; t < 15; t++) step(s, t === 0 ? aimRight : idle, fireStats);
    // Both adjacent oil tiles ignite into spent soot + burnPool hazards.
    expect(s.blocks.every((b) => b.kind === 'debris' && b.spent === true)).toBe(true);
    expect(s.hazards.filter((h) => h.kind === 'burnPool')).toHaveLength(2);
    // The burnPool hurts the monster standing on it.
    const hpAfter = e.hp;
    for (let t = 0; t < 25; t++) step(s, idle, DEFAULT_STATS);
    expect(e.hp).toBeLessThan(hpAfter);
  });

  it('explosive barrels detonate when shot, chain to adjacent barrels, break cracked rocks and damage enemies', () => {
    const s = testRoom([
      { col: 9, row: 4, kind: 'barrel', hp: BARREL_HP },
      { col: 10, row: 4, kind: 'barrel', hp: BARREL_HP },
      { col: 11, row: 4, kind: 'rock', cracked: true },
    ]);
    const e = spawnEnemy(s, 'shooter', 10 * TILE + 8, 5 * TILE + 4);
    e.hp = 10;
    for (let t = 0; t < 30; t++) step(s, aimRight, DEFAULT_STATS);
    expect(s.blocks.every((b) => b.kind === 'debris')).toBe(true);
    expect(e.hp).toBeLessThan(10);
    // Cracked rock popped 2 coins and 1 armor heart.
    expect(s.pickups.filter((p) => p.kind === 'coin').length).toBeGreaterThanOrEqual(2);
    expect(s.pickups.filter((p) => p.kind === 'armor').length).toBe(1);
    expect(s.events?.some((ev) => ev.t === 'barrel')).toBe(true);
    expect(s.events?.some((ev) => ev.t === 'cracked')).toBe(true);
  });

  it('breaking many crates drops coins/hearts and never spawns pests in an already cleared room', () => {
    let coins = 0, hearts = 0, pests = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = createRoom(seed, DEFAULT_STATS);
      s.enemies = [];
      s.cleared = true;
      s.blocks = [{ col: 9, row: 4, kind: 'crate', hp: 1 }];
      for (let t = 0; t < 15; t++) step(s, t === 0 ? aimRight : idle, DEFAULT_STATS);
      coins += s.pickups.filter((p) => p.kind === 'coin').length;
      hearts += s.pickups.filter((p) => p.kind === 'heart').length;
      pests += s.enemies.length;
    }
    expect(coins + hearts).toBeGreaterThan(0);
    expect(pests).toBe(0);
  });

  it('a dashing charger smashes a cracked rock into treasure', () => {
    const s = testRoom([{ col: 8, row: 4, kind: 'rock', cracked: true }]);
    s.player.x = 11 * TILE;
    s.player.y = 4 * TILE + 8;
    const c = spawnEnemy(s, 'charger', 5 * TILE + 8, 4 * TILE + 8);
    c.timer = 1;
    for (let t = 0; t < 60; t++) step(s, idle, DEFAULT_STATS);
    expect(s.blocks[0].kind).toBe('debris');
    expect(s.pickups.some((p) => p.kind === 'armor')).toBe(true);
  });
});

describe('Pillar 2 — Phase Signature Map Mechanics', () => {
  it('Porão cobwebs slow walking and burn away when hit by fire shots', () => {
    const clean = testRoom([]);
    spawnEnemy(clean, 'shooter', 200, 40);
    for (let t = 0; t < 10; t++) step(clean, right, DEFAULT_STATS);
    const normalDist = clean.player.x - 120;

    const webbed = testRoom([{ col: 7, row: 4, kind: 'web' }, { col: 8, row: 4, kind: 'web' }]);
    spawnEnemy(webbed, 'shooter', 200, 40);
    for (let t = 0; t < 10; t++) step(webbed, right, DEFAULT_STATS);
    const webDist = webbed.player.x - 120;
    expect(webDist).toBeCloseTo(normalDist * WEB_SLOW, 1);

    // Shooting fire burns away the web ahead.
    const fireStats: Stats = { ...DEFAULT_STATS, fire: 1 };
    for (let t = 0; t < 10; t++) step(webbed, t === 0 ? aimRight : idle, fireStats);
    expect(webbed.blocks[1]).toMatchObject({ kind: 'debris', spent: true });
  });

  it('Fornalha flame vents erupt on stage 3, hurting player and burning monsters, and turn off when cleared', () => {
    const s = testRoom([{ col: 7, row: 4, kind: 'vent', phase: 0 }], 32);
    const e = spawnEnemy(s, 'shooter', 7 * TILE + 8, 4 * TILE + 8);
    e.hp = 10;
    s.player.x = 7 * TILE + 8;
    s.player.y = 4 * TILE + 8;
    step(s, idle, DEFAULT_STATS);
    expect(s.player.hp).toBeLessThan(DEFAULT_STATS.maxHp);
    expect(e.hp).toBeLessThan(10);
    expect(e.fx?.burn).toBeGreaterThan(0);

    // Once cleared, vents stop hurting.
    s.enemies = [];
    s.cleared = true;
    s.player.hp = 6;
    s.player.invuln = 0;
    step(s, idle, DEFAULT_STATS);
    expect(s.player.hp).toBe(6);
  });

  it('Biblioteca teleport runes warp the player between pairs with a cooldown', () => {
    const s = testRoom([
      { col: 7, row: 4, kind: 'rune' },
      { col: 11, row: 4, kind: 'rune' },
    ]);
    // Player spawns at (120, 72) which is tile (7, 4) centre.
    step(s, idle, DEFAULT_STATS);
    expect(s.player.x).toBe(11 * TILE + 8);
    expect(s.player.y).toBe(4 * TILE + 8);
    expect(s.player.warpCd).toBe(RUNE_COOLDOWN);
    expect(s.events?.some((ev) => ev.t === 'warp')).toBe(true);
    // Standing on the destination rune does not immediately warp back.
    for (let t = 0; t < 10; t++) step(s, idle, DEFAULT_STATS);
    expect(s.player.x).toBe(11 * TILE + 8);
  });

  it('Biblioteca warding totem halves damage to nearby monsters until destroyed', () => {
    const s = testRoom([{ col: 9, row: 4, kind: 'totem', hp: TOTEM_HP }]);
    const e = spawnEnemy(s, 'shooter', 10 * TILE + 8, 5 * TILE + 8);
    e.hp = 10;
    // Shoot an unobstructed shot at e while totem is alive.
    s.player.x = 8 * TILE + 8;
    s.player.y = 5 * TILE + 8;
    for (let t = 0; t < 15; t++) step(s, t === 0 ? aimRight : idle, DEFAULT_STATS);
    expect(e.hp).toBeCloseTo(10 - DEFAULT_STATS.damage * TOTEM_REDUCE, 4);

    // Now break the totem and shoot e again: full damage applies.
    s.blocks[0].kind = 'debris';
    const before = e.hp;
    for (let t = 0; t < 15; t++) step(s, t === 0 ? aimRight : idle, DEFAULT_STATS);
    expect(e.hp).toBeCloseTo(before - DEFAULT_STATS.damage, 4);
  });
});

describe('Pillar 3 — Expanded Layouts & Combat Traps', () => {
  it('has 60+ layouts including dedicated signature layouts for all four phases', () => {
    expect(LAYOUTS.length).toBeGreaterThanOrEqual(60);
    for (const phase of [1, 2, 3, 4] as Phase[]) {
      expect(LAYOUTS.filter((l) => l.phase === phase).length, `phase ${phase}`).toBeGreaterThanOrEqual(6);
    }
  });

  it('turret darts hit monsters in crossfire', () => {
    const s = testRoom([{ col: 3, row: 4, kind: 'turret', dir: 'right' }]);
    s.player.x = 40;
    s.player.y = 110;
    const e = spawnEnemy(s, 'shooter', 8 * TILE + 8, 4 * TILE + 8);
    e.hp = 10;
    for (let t = 0; t < TURRET_PERIOD + 40; t++) step(s, idle, DEFAULT_STATS);
    expect(e.hp).toBeLessThanOrEqual(10 - DART_ENEMY_DAMAGE);
  });

  it('pressing a floor button in a normal room disables traps without dropping a duplicate challenge item', () => {
    const f = createFloor(5, 1);
    const normal = f.layout.rooms.find((r) => r.kind === 'normal')!;
    f.blocks[normal.id] = [{ col: 7, row: 4, kind: 'button' }, { col: 3, row: 4, kind: 'turret', dir: 'right' }];
    enterRoom(f, normal.id, null);
    f.room.player.x = 7 * TILE + 8;
    f.room.player.y = 4 * TILE + 8;
    stepFloor(f, idle);
    expect(f.room.trapsOff).toBe(true);
    expect(f.room.pickups.some((p) => p.kind === 'item')).toBe(false);
  });
});

describe('Pillar 4 — Sprint, Loops, Ambushes, Waves, Champions & Cracked Rocks', () => {
  it('grants out-of-combat sprint in cleared rooms, and normal speed during combat', () => {
    const f = createFloor(5, 1);
    // Start room is cleared -> sprint active.
    const x0 = f.room.player.x;
    for (let t = 0; t < 10; t++) stepFloor(f, right);
    const clearedDist = f.room.player.x - x0;
    expect(clearedDist).toBeCloseTo(DEFAULT_STATS.speed * CLEAR_SPEED_BOOST * DT * 10, 1);

    // Uncleared normal room -> base speed.
    const normal = f.layout.rooms.find((r) => r.kind === 'normal')!;
    enterRoom(f, normal.id, null);
    f.room.blocks = [];
    f.room.player.x = 60;
    f.room.player.y = 72;
    for (let t = 0; t < 10; t++) stepFloor(f, right);
    expect(f.room.player.x - 60).toBeCloseTo(DEFAULT_STATS.speed * DT * 10, 1);
  });

  it('creates controlled 1-loop dungeons on roughly half of seeds while keeping all special rooms as dead ends', () => {
    let withLoop = 0, withoutLoop = 0;
    const special = new Set(['boss', 'item', 'challenge', 'shop', 'sacrifice', 'ambush']);
    for (let seed = 1; seed <= 200; seed++) {
      const f = generateFloor(seed, 1);
      const edges = f.rooms.reduce((n, r) => n + Object.keys(r.doors).length, 0) / 2;
      expect(edges === f.rooms.length - 1 || edges === f.rooms.length, `seed ${seed} edges=${edges}`).toBe(true);
      if (edges === f.rooms.length) withLoop++;
      else withoutLoop++;
      for (const r of f.rooms) {
        if (special.has(r.kind)) expect(Object.keys(r.doors).length, `seed ${seed} ${r.kind}`).toBe(1);
      }
    }
    expect(withLoop).toBeGreaterThan(50);
    expect(withoutLoop).toBeGreaterThan(50);
  });

  it('marks one cracked rock on floors that have rocks', () => {
    let found = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const f = generateFloor(seed, 1);
      const cracked = f.rooms.flatMap((r) => r.blocks).filter((b) => b.cracked === true);
      const rocks = f.rooms.filter((r) => r.kind === 'normal').flatMap((r) => r.blocks).filter((b) => b.kind === 'rock');
      if (rocks.length > 0) {
        expect(cracked).toHaveLength(1);
        found++;
      }
    }
    expect(found).toBeGreaterThan(30);
  });

  it('ambush room stays open until triggered, runs two waves, then drops coins, armor and a heart', () => {
    let seed = 1;
    while (generateFloor(seed, 1).ambushId === undefined && seed < 100) seed++;
    const f = createFloor(seed, 1);
    const id = f.layout.ambushId!;
    expect(id).toBeDefined();
    enterRoom(f, id, 'down');
    expect(f.room.ambush).toBe('waiting');
    expect(f.room.cleared).toBe(true);
    // Walk up to the centre chest to trigger the ambush.
    f.room.player.x = 120;
    f.room.player.y = 88;
    stepFloor(f, idle);
    expect(f.room.ambush).toBe('wave1');
    expect(f.room.cleared).toBe(false);
    // Wait out Wave 1 telegraph.
    for (let t = 0; t <= WAVE_WARN + 2; t++) stepFloor(f, idle);
    expect(f.room.enemies.length).toBeGreaterThan(0);
    // Defeat Wave 1 -> transitions to Wave 2 telegraph.
    f.room.enemies = [];
    for (let t = 0; t <= WAVE_WARN + 2; t++) stepFloor(f, idle);
    expect(f.room.ambush).toBe('wave2');
    expect(f.room.enemies.length).toBeGreaterThan(0);
    // Defeat Wave 2 -> chest opens with coins, armor and heart.
    f.room.enemies = [];
    stepFloor(f, idle);
    expect(f.room.ambush).toBe('done');
    expect(f.cleared[id]).toBe(true);
    expect(f.room.trapsOff).toBe(true);
    expect(f.room.pickups.filter((p) => p.kind === 'coin')).toHaveLength(AMBUSH_COINS);
    expect(f.room.pickups.filter((p) => p.kind === 'armor')).toHaveLength(1);
    expect(f.room.pickups.filter((p) => p.kind === 'heart')).toHaveLength(1);
  });

  it('armor pickups grant 2 blue half-hearts up to ARMOR_MAX and stay when capped', () => {
    const f = createFloor(5, 1);
    f.room.pickups.push({ id: 999, kind: 'armor', x: f.room.player.x, y: f.room.player.y });
    stepFloor(f, idle);
    expect(f.room.player.armor).toBe(2);
    expect(f.room.pickups).toHaveLength(0);
    f.room.player.armor = ARMOR_MAX;
    f.room.pickups.push({ id: 1000, kind: 'armor', x: f.room.player.x, y: f.room.player.y });
    stepFloor(f, idle);
    expect(f.room.player.armor).toBe(ARMOR_MAX);
    expect(f.room.pickups).toHaveLength(1);
  });

  it('2-wave rooms telegraph and spawn wave 2 after wave 1 is cleared', () => {
    let found = false;
    for (let seed = 1; seed <= 60 && !found; seed++) {
      const f = createFloor(seed, 1);
      const waveRoom = f.layout.rooms.find((r) => r.kind === 'normal' && r.spawns.some((s) => s.wave === 2));
      if (!waveRoom) continue;
      found = true;
      enterRoom(f, waveRoom.id, 'left');
      expect(f.room.pendingWave?.length).toBeGreaterThan(0);
      f.room.enemies = [];
      stepFloor(f, idle);
      expect(f.cleared[waveRoom.id]).toBe(false);
      expect(f.room.waveWarn).toBe(WAVE_WARN);
      for (let t = 0; t < WAVE_WARN; t++) stepFloor(f, idle);
      expect(f.room.enemies.length).toBeGreaterThan(0);
      expect(f.room.pendingWave).toBeUndefined();
    }
    expect(found).toBe(true);
  });

  it('champions have higher health, ice champions burst on death, and champions drop a coin or heart', () => {
    const s = testRoom([]);
    const e = spawnEnemy(s, 'chaser', 160, 72);
    e.elite = 'ice';
    e.hp = Math.round(ENEMY.chaser.hp * ELITE_HP_SCALE);
    expect(e.hp).toBeGreaterThan(ENEMY.chaser.hp);
    e.hp = 0;
    step(s, idle, DEFAULT_STATS);
    expect(s.enemyBullets.filter((b) => b.look === 'ice')).toHaveLength(4);
    expect(s.pickups.some((p) => p.kind === 'coin' || p.kind === 'heart')).toBe(true);
  });
});
