import { describe, it, expect } from 'vitest';
import { BOSS_KINDS, ENEMY, OGRE_AIR, type Enemy, type EnemyKind } from '@simplegame/shared';
import { ENEMY_PROFILES, createAnimMemory, updateEnemyPose } from '../src/enemyAnim';

function makeEnemy(kind: EnemyKind, over: Partial<Enemy> = {}): Enemy {
  return {
    id: 7, kind, x: 100, y: 72, hp: ENEMY[kind].hp, maxHp: ENEMY[kind].hp,
    vx: 0, vy: 0, timer: 30, phase: 0,
    ...over,
  };
}

describe('ENEMY_PROFILES', () => {
  it('defines a tailored animation profile for every single enemy and boss kind', () => {
    const kinds = Object.keys(ENEMY) as EnemyKind[];
    expect(kinds.length).toBe(31);
    for (const kind of kinds) {
      const p = ENEMY_PROFILES[kind];
      expect(p, kind).toBeDefined();
      expect(p.breathAmp, kind).toBeGreaterThan(0);
      expect(p.strideAmp, kind).toBeGreaterThan(0);
      expect(p.tiltDeg, kind).toBeGreaterThan(0);
      expect(p.deathColor, kind).toBeGreaterThan(0);
    }
    for (const boss of BOSS_KINDS) {
      expect(ENEMY_PROFILES[boss].heavy, boss).toBe(true);
    }
  });
});

describe('updateEnemyPose', () => {
  it('pops in elastically over the first 10 ticks then settles near 1x scale', () => {
    const e = makeEnemy('chaser');
    const mem = createAnimMemory(e, 0);
    const first = updateEnemyPose(e, mem, 1, 1);
    expect(first.scaleY).toBeLessThan(0.75);
    expect(first.scaleX).toBeGreaterThan(1.1);
    for (let t = 2; t <= 15; t++) updateEnemyPose(e, mem, t, 1);
    const settled = updateEnemyPose(e, mem, 16, 1);
    expect(settled.scaleY).toBeGreaterThan(0.8);
    expect(settled.scaleY).toBeLessThan(1.25);
  });

  it('animates movement with tilt, squash/stretch and shadow response across all styles', () => {
    for (const kind of ['chaser', 'bat', 'ogre', 'charger', 'slug', 'skeleton'] as EnemyKind[]) {
      const e = makeEnemy(kind);
      const mem = createAnimMemory(e, 0);
      for (let t = 1; t <= 12; t++) updateEnemyPose(e, mem, t, 1);
      const angles = new Set<number>();
      const scales = new Set<number>();
      for (let t = 13; t <= 35; t++) {
        e.x += 2;
        const pose = updateEnemyPose(e, mem, t, 1);
        angles.add(Math.round(pose.angleDeg * 10));
        scales.add(Math.round(pose.scaleY * 100));
      }
      expect(angles.size, `${kind} angle motion`).toBeGreaterThan(4);
      expect(scales.size, `${kind} scale motion`).toBeGreaterThan(3);
    }
  });

  it('keeps hovering enemies & bosses lifted off their shadow', () => {
    for (const kind of ['bat', 'necroBoss', 'bibliotecario', 'demon', 'kingBoss'] as EnemyKind[]) {
      const e = makeEnemy(kind);
      const mem = createAnimMemory(e, 0);
      for (let t = 1; t <= 12; t++) updateEnemyPose(e, mem, t, 1);
      const pose = updateEnemyPose(e, mem, 13, 1);
      expect(pose.offsetY, kind).toBeLessThan(-0.5);
      expect(pose.shadowScale, kind).toBeLessThan(1);
    }
  });

  it('coils on wind-up, stretches with afterimages on dash, and detects teleports', () => {
    const e = makeEnemy('charger', { phase: 1 });
    const mem = createAnimMemory(e, 0);
    for (let t = 1; t <= 12; t++) updateEnemyPose(e, mem, t, 1);
    const windup = updateEnemyPose(e, mem, 13, 1);
    expect(windup.scaleX).toBeGreaterThan(1.1);
    expect(windup.scaleY).toBeLessThan(0.9);

    e.phase = 2;
    e.x += 5;
    const dash = updateEnemyPose(e, mem, 14, 1);
    expect(dash.scaleX).toBeGreaterThan(1.15);
    expect(dash.dashTrail).toBe(true);

    // Shaman teleport jump > 22px sets teleported flag and records origin.
    const sh = makeEnemy('shaman', { x: 40, y: 40 });
    const smem = createAnimMemory(sh, 0);
    updateEnemyPose(sh, smem, 1, 1);
    sh.x = 180;
    sh.y = 100;
    const tp = updateEnemyPose(sh, smem, 2, 1);
    expect(tp.teleported).toBe(true);
    expect(smem.teleportedFrom).toEqual({ x: 40, y: 40 });
  });

  it('reacts physically to damage, ranged shot recoil, boss stage hold, and landing slams', () => {
    const e = makeEnemy('shooter', { timer: 2 });
    const mem = createAnimMemory(e, 0);
    for (let t = 1; t <= 12; t++) updateEnemyPose(e, mem, t, 1);
    // Damage triggers hit recoil squash.
    e.hp -= 1;
    updateEnemyPose(e, mem, 13, 1);
    expect(mem.hitPulse).toBeGreaterThan(0.8);
    // Timer reset triggers cast stretch recoil.
    e.timer = 60;
    updateEnemyPose(e, mem, 14, 1);
    expect(mem.castPulse).toBeGreaterThan(0.8);

    // Boss landing from leap triggers slam squash.
    const ogre = makeEnemy('ogre', { air: true, timer: OGRE_AIR / 2 });
    const omem = createAnimMemory(ogre, 0);
    for (let t = 1; t <= 12; t++) updateEnemyPose(ogre, omem, t, 1);
    const midAir = updateEnemyPose(ogre, omem, 13, 1);
    expect(midAir.offsetY).toBeLessThan(-25);
    ogre.air = false;
    const landed = updateEnemyPose(ogre, omem, 14, 1);
    expect(omem.landPulse).toBeGreaterThan(0.8);
    expect(landed.scaleX).toBeGreaterThan(1.15);

    // Boss holding between stages swells and levitates.
    ogre.hold = 20;
    for (let t = 15; t <= 26; t++) updateEnemyPose(ogre, omem, t, 1);
    const roar = updateEnemyPose(ogre, omem, 27, 1);
    expect(roar.offsetY).toBeLessThan(-1.5);
    expect(roar.animRate).toBe(1.8);
  });

  it('pauses motion when frozen and does not spam particles on duplicate render frames', () => {
    const e = makeEnemy('demon', { fx: { frozen: 30 } });
    const mem = createAnimMemory(e, 0);
    for (let t = 1; t <= 12; t++) updateEnemyPose(e, mem, t, 1);
    const fz = updateEnemyPose(e, mem, 13, 1);
    expect(fz.animRate).toBe(0);
    expect(fz.ambient).toBe(false);

    // Unfrozen demon: calling twice at the same sim tick (60Hz render interpolation) only emits ambient on stepped ticks.
    e.fx = undefined;
    let sameTickAmbients = 0;
    for (let t = 14; t <= 60; t++) {
      updateEnemyPose(e, mem, t, 0.5);
      const dup = updateEnemyPose(e, mem, t, 0.5);
      if (dup.ambient) sameTickAmbients++;
    }
    expect(sameTickAmbients).toBe(0);
  });
});
