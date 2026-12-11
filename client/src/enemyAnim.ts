/**
 * Per-kind procedural animation rig for every enemy and boss (pure math, no Phaser).
 *
 * The atlas sprites carry 4-frame loops that keep footprints steady for readable hitboxes; this
 * module layers lively squash-and-stretch, creature-specific gait (slime bounce, hovering bob,
 * heavy stomp waddle, frantic skitter, slithering crawl), wind-up coil & tremble, dash lean +
 * afterimages, shot/attack recoil, hit impact squish, spawn pop-in and boss stage-roar drama on
 * top of those frames so every monster feels physical and alive without moving its hitbox.
 */
import { CHORT_HOP, ENEMY, OGRE_AIR, isBoss, type Enemy, type EnemyKind } from '@simplegame/shared';
import { WINDUP_PHASE } from './names';

export type MoveStyle = 'waddle' | 'slime' | 'hover' | 'stomp' | 'skitter' | 'crawl';

export interface EnemyAnimProfile {
  style: MoveStyle;
  /** Idle breathing squash/stretch amplitude (0..0.15). */
  breathAmp: number;
  /** Breathing cycle speed (rad per tick at 30 Hz). */
  breathRate: number;
  /** Locomotion squash/hop intensity when moving. */
  strideAmp: number;
  /** Max gait rock / banking angle in degrees. */
  tiltDeg: number;
  /** Base altitude hover above the shadow (world px; 0 for grounded). */
  hoverPx: number;
  /** Primary color for death chunks & bursts. */
  deathColor: number;
  /** Optional ambient particle color (embers, ooze, runes, ink, gold). */
  ambientColor?: number;
  /** Ticks between ambient particles (halved when enraged/stage 2+). */
  ambientEvery?: number;
  /** Heavy unit: tighter hit squash, footstep dust puffs when moving. */
  heavy?: boolean;
  /** Color of ghostly motion afterimages during dashes/lunges. */
  dashTrailColor?: number;
}

/** Exhaustive animation personality for all 31 enemy and boss kinds. */
export const ENEMY_PROFILES: Record<EnemyKind, EnemyAnimProfile> = {
  // ── Slimes & Slugs ──
  chaser:        { style: 'slime',   breathAmp: 0.11, breathRate: 0.22, strideAmp: 0.20, tiltDeg: 6,  hoverPx: 0,   deathColor: 0x8be858, ambientColor: 0x6cd048, ambientEvery: 34 },
  slug:          { style: 'crawl',   breathAmp: 0.10, breathRate: 0.18, strideAmp: 0.18, tiltDeg: 4,  hoverPx: 0,   deathColor: 0x76d84e, ambientColor: 0x64c842, ambientEvery: 26 },
  tinySlug:      { style: 'crawl',   breathAmp: 0.11, breathRate: 0.30, strideAmp: 0.22, tiltDeg: 7,  hoverPx: 0,   deathColor: 0x9ae878 },
  queenSlug:     { style: 'slime',   breathAmp: 0.10, breathRate: 0.15, strideAmp: 0.16, tiltDeg: 5,  hoverPx: 0,   deathColor: 0x7ee058, ambientColor: 0x5cc43e, ambientEvery: 16, heavy: true },
  mud:           { style: 'slime',   breathAmp: 0.10, breathRate: 0.20, strideAmp: 0.16, tiltDeg: 5,  hoverPx: 0,   deathColor: 0x8a6a4a, ambientColor: 0x70543a, ambientEvery: 28 },

  // ── Flyers & Arcane Casters ──
  bat:           { style: 'hover',   breathAmp: 0.09, breathRate: 0.44, strideAmp: 0.14, tiltDeg: 14, hoverPx: 4.0, deathColor: 0xd85868, dashTrailColor: 0xd04860 },
  shooter:       { style: 'hover',   breathAmp: 0.06, breathRate: 0.16, strideAmp: 0.08, tiltDeg: 4,  hoverPx: 1.6, deathColor: 0xb870ff, ambientColor: 0xa05cff, ambientEvery: 32 },
  shaman:        { style: 'hover',   breathAmp: 0.07, breathRate: 0.20, strideAmp: 0.10, tiltDeg: 6,  hoverPx: 2.0, deathColor: 0x8ce880, ambientColor: 0x6ce89c, ambientEvery: 24, dashTrailColor: 0x6ce89c },
  doc:           { style: 'waddle',  breathAmp: 0.07, breathRate: 0.18, strideAmp: 0.10, tiltDeg: 6,  hoverPx: 0,   deathColor: 0xc8a840, ambientColor: 0x90d848, ambientEvery: 28 },
  escriba:       { style: 'hover',   breathAmp: 0.06, breathRate: 0.19, strideAmp: 0.09, tiltDeg: 7,  hoverPx: 2.4, deathColor: 0x7ca8ff, ambientColor: 0x6a9cff, ambientEvery: 28 },
  necroBoss:     { style: 'hover',   breathAmp: 0.07, breathRate: 0.14, strideAmp: 0.09, tiltDeg: 5,  hoverPx: 3.5, deathColor: 0xc860ff, ambientColor: 0xa848ff, ambientEvery: 14, heavy: true, dashTrailColor: 0xa848ff },
  bibliotecario: { style: 'hover',   breathAmp: 0.07, breathRate: 0.15, strideAmp: 0.09, tiltDeg: 6,  hoverPx: 3.5, deathColor: 0x80c8ff, ambientColor: 0xffe27a, ambientEvery: 14, heavy: true, dashTrailColor: 0x70b8ff },

  // ── Heavy Stompers & Titans ──
  orc:           { style: 'stomp',   breathAmp: 0.07, breathRate: 0.20, strideAmp: 0.14, tiltDeg: 8,  hoverPx: 0,   deathColor: 0x78b850, heavy: true },
  brute:         { style: 'stomp',   breathAmp: 0.06, breathRate: 0.16, strideAmp: 0.12, tiltDeg: 6,  hoverPx: 0,   deathColor: 0x90a070, heavy: true },
  ogre:          { style: 'stomp',   breathAmp: 0.07, breathRate: 0.14, strideAmp: 0.14, tiltDeg: 8,  hoverPx: 0,   deathColor: 0x6cb848, heavy: true, dashTrailColor: 0x88c860 },
  bigZombie:     { style: 'stomp',   breathAmp: 0.07, breathRate: 0.13, strideAmp: 0.13, tiltDeg: 9,  hoverPx: 0,   deathColor: 0x7ec868, ambientColor: 0x68c448, ambientEvery: 20, heavy: true },
  crocodilo:     { style: 'crawl',   breathAmp: 0.08, breathRate: 0.17, strideAmp: 0.15, tiltDeg: 7,  hoverPx: 0,   deathColor: 0x5ec86e, ambientColor: 0x4ca870, ambientEvery: 22, heavy: true, dashTrailColor: 0x4cc878 },
  forjador:      { style: 'stomp',   breathAmp: 0.07, breathRate: 0.15, strideAmp: 0.13, tiltDeg: 7,  hoverPx: 0,   deathColor: 0xff7a2a, ambientColor: 0xff9a2a, ambientEvery: 12, heavy: true, dashTrailColor: 0xff6a20 },
  golemLivros:   { style: 'stomp',   breathAmp: 0.06, breathRate: 0.12, strideAmp: 0.12, tiltDeg: 6,  hoverPx: 0,   deathColor: 0xd8c898, ambientColor: 0xf0e4c0, ambientEvery: 18, heavy: true },

  // ── Skitterers, Dashers & Undead ──
  charger:       { style: 'skitter', breathAmp: 0.08, breathRate: 0.28, strideAmp: 0.18, tiltDeg: 10, hoverPx: 0,   deathColor: 0x80d058, dashTrailColor: 0xff6a4a },
  drowned:       { style: 'skitter', breathAmp: 0.08, breathRate: 0.24, strideAmp: 0.16, tiltDeg: 9,  hoverPx: 0,   deathColor: 0x58a8c8, ambientColor: 0x4a9aff, ambientEvery: 30, dashTrailColor: 0x58b8e0 },
  wogol:         { style: 'skitter', breathAmp: 0.08, breathRate: 0.26, strideAmp: 0.17, tiltDeg: 10, hoverPx: 0,   deathColor: 0xe05040, dashTrailColor: 0xff4838 },
  tinyZombie:    { style: 'skitter', breathAmp: 0.09, breathRate: 0.36, strideAmp: 0.22, tiltDeg: 12, hoverPx: 0,   deathColor: 0x8ad878 },
  traca:         { style: 'skitter', breathAmp: 0.09, breathRate: 0.42, strideAmp: 0.20, tiltDeg: 13, hoverPx: 0,   deathColor: 0xd8d0b8 },
  skeleton:      { style: 'waddle',  breathAmp: 0.06, breathRate: 0.22, strideAmp: 0.14, tiltDeg: 8,  hoverPx: 0,   deathColor: 0xe8e2d4 },
  pumpkin:       { style: 'waddle',  breathAmp: 0.10, breathRate: 0.24, strideAmp: 0.16, tiltDeg: 10, hoverPx: 0,   deathColor: 0xff9028, ambientColor: 0xff8020, ambientEvery: 30 },
  ratKing:       { style: 'skitter', breathAmp: 0.08, breathRate: 0.25, strideAmp: 0.16, tiltDeg: 10, hoverPx: 0,   deathColor: 0xb89a78, heavy: true, dashTrailColor: 0xd0a878 },

  // ── Demons & Royalty ──
  chort:         { style: 'skitter', breathAmp: 0.09, breathRate: 0.28, strideAmp: 0.18, tiltDeg: 10, hoverPx: 0,   deathColor: 0xff5a3a, ambientColor: 0xff6a2a, ambientEvery: 26, dashTrailColor: 0xff6030 },
  demon:         { style: 'hover',   breathAmp: 0.08, breathRate: 0.16, strideAmp: 0.11, tiltDeg: 6,  hoverPx: 2.5, deathColor: 0xff4838, ambientColor: 0xff6a20, ambientEvery: 12, heavy: true, dashTrailColor: 0xff4828 },
  chortBoss:     { style: 'skitter', breathAmp: 0.09, breathRate: 0.20, strideAmp: 0.16, tiltDeg: 9,  hoverPx: 0,   deathColor: 0xff5030, ambientColor: 0xff7828, ambientEvery: 12, heavy: true, dashTrailColor: 0xff5828 },
  kingBoss:      { style: 'hover',   breathAmp: 0.08, breathRate: 0.15, strideAmp: 0.10, tiltDeg: 6,  hoverPx: 3.0, deathColor: 0xffe060, ambientColor: 0xffd24a, ambientEvery: 10, heavy: true, dashTrailColor: 0xffd24a },
};

/** Per-enemy animation memory carried across render frames on the client. */
export interface EnemyAnimMemory {
  age: number;
  simTick: number;
  lastX: number;
  lastY: number;
  /** Cached horizontal/vertical displacement and speed from the latest 30 Hz simulation tick. */
  moveDx: number;
  moveDy: number;
  speedPxPerSec: number;
  lastHp: number;
  lastTimer: number;
  lastPhase: number;
  lastAir: boolean;
  lastBsT: number;
  lastTele: number;
  lastBlockedAt: number | undefined;
  /** 1 -> 0 decaying pulses for juicy reactive motion. */
  hitPulse: number;
  hitSign: number;
  castPulse: number;
  landPulse: number;
  /** Smoothly accumulated locomotion & breathing time (advances at render frame rate). */
  stride: number;
  visualTick: number;
  /** Teleport coordinates when a jump > 22px happens in one sim tick. */
  teleportedFrom?: { x: number; y: number };
}

export function createAnimMemory(e: Enemy, tick = 0): EnemyAnimMemory {
  return {
    age: 0,
    simTick: tick,
    lastX: e.x,
    lastY: e.y,
    moveDx: 0,
    moveDy: 0,
    speedPxPerSec: 0,
    lastHp: e.hp,
    lastTimer: e.timer,
    lastPhase: e.phase,
    lastAir: e.air === true,
    lastBsT: e.bs?.t ?? -1,
    lastTele: e.tele ?? 0,
    lastBlockedAt: e.blockedAt,
    hitPulse: 0,
    hitSign: 1,
    castPulse: 0,
    landPulse: 0,
    stride: (e.id * 2.39996) % (Math.PI * 2),
    visualTick: tick,
  };
}

export interface EnemyPose {
  /** Multipliers applied on top of the sprite's base scale (preserves flipX via sign handled by caller). */
  scaleX: number;
  scaleY: number;
  /** Sprite tilt in degrees. */
  angleDeg: number;
  /** Local world-pixel offsets from the grounded feet position. */
  offsetX: number;
  offsetY: number;
  /** Shadow scale & alpha, responding to altitude and squash. */
  shadowScale: number;
  shadowAlpha: number;
  /** Playback speed multiplier for the 4-frame atlas animation. */
  animRate: number;
  /** Sprite alpha (submerged mud / leaping ogre / normal). */
  alpha: number;
  /** Emit a ghostly afterimage on this tick. */
  dashTrail: boolean;
  /** Emit a small footstep dust speck on this tick. */
  stompDust: boolean;
  /** Emit a subtle ambient particle (ember, ooze, spark) on this tick. */
  ambient: boolean;
  /** True when the monster just teleported from `teleportedFrom`. */
  teleported: boolean;
}

const RANGED_CASTERS: ReadonlySet<EnemyKind> = new Set(['shooter', 'skeleton', 'doc', 'escriba']);
const DASH_KINDS: ReadonlySet<EnemyKind> = new Set(['charger', 'wogol', 'drowned']);

/**
 * Advances `mem` by one visual frame and computes the procedural pose for `e`.
 * Pass `deltaTicks` (typically 1 per sim tick, or clamped `deltaMs / 33.33` per render frame).
 */
export function updateEnemyPose(e: Enemy, mem: EnemyAnimMemory, tick: number, deltaTicks = 1): EnemyPose {
  const dt = Math.max(0.05, Math.min(2, deltaTicks));
  const prof = ENEMY_PROFILES[e.kind];
  const boss = isBoss(e.kind);
  const frozen = (e.fx?.frozen ?? 0) > 0;
  const iced = (e.fx?.ice ?? 0) > 0;
  const feared = (e.fx?.fear ?? 0) > 0;
  const holding = boss && (e.hold ?? 0) > 0;

  const simDelta = tick - mem.simTick;
  const stepped = simDelta > 0;
  let teleported = false;
  mem.teleportedFrom = undefined;

  if (stepped) {
    const dx = e.x - mem.lastX;
    const dy = e.y - mem.lastY;
    const stepDist = Math.hypot(dx, dy);
    teleported = stepDist > 22 && !e.air && !mem.lastAir;
    if (teleported) mem.teleportedFrom = { x: mem.lastX, y: mem.lastY };
    mem.moveDx = teleported ? 0 : dx / simDelta;
    mem.moveDy = teleported ? 0 : dy / simDelta;
    mem.speedPxPerSec = teleported ? 0 : (stepDist / simDelta) * 30;

    // Detect discrete state transitions to fire snappy reactive pulses.
    if (e.hp < mem.lastHp) {
      mem.hitPulse = 1;
      mem.hitSign = dx !== 0 ? Math.sign(dx) : (e.id % 2 === 0 ? 1 : -1);
    }
    if (e.blockedAt !== undefined && e.blockedAt !== mem.lastBlockedAt) {
      mem.hitPulse = Math.max(mem.hitPulse, 0.7);
    }
    if (RANGED_CASTERS.has(e.kind) && e.timer > mem.lastTimer + 10) {
      mem.castPulse = 1;
    }
    if (boss && mem.lastTele > 0 && (e.tele ?? 0) === 0 && (e.bs?.t ?? -1) >= 0) {
      mem.castPulse = 1;
    }
    if (mem.lastAir && !e.air) {
      mem.landPulse = 1;
    }

    mem.simTick = tick;
    mem.lastX = e.x;
    mem.lastY = e.y;
    mem.lastHp = e.hp;
    mem.lastTimer = e.timer;
    mem.lastPhase = e.phase;
    mem.lastAir = e.air === true;
    mem.lastBsT = e.bs?.t ?? -1;
    mem.lastTele = e.tele ?? 0;
    mem.lastBlockedAt = e.blockedAt;
  }

  // Advance smooth visual timers at render rate (works identically at 30, 60 or 120 Hz).
  mem.age += dt;
  mem.visualTick += dt;
  const vtick = mem.visualTick;
  const dx = mem.moveDx;
  const speedPxPerSec = mem.speedPxPerSec;
  const moving = speedPxPerSec > 8;
  const speedRatio = Math.min(2.2, speedPxPerSec / Math.max(18, ENEMY[e.kind].speed || 35));
  const stageSpeed = e.lastStand ? 1.45 : e.enraged ? 1.2 : 1;
  const rateScale = frozen ? 0 : (iced ? 0.5 : 1) * (feared ? 1.55 : 1) * stageSpeed;

  const prevStride = mem.stride;
  if (!frozen) {
    mem.stride += (moving ? 0.24 + 0.24 * speedRatio : prof.breathRate) * rateScale * dt;
  }
  mem.hitPulse = Math.max(0, mem.hitPulse - 0.14 * dt);
  mem.castPulse = Math.max(0, mem.castPulse - 0.13 * dt);
  mem.landPulse = Math.max(0, mem.landPulse - 0.11 * dt);

  let scaleX = 1;
  let scaleY = 1;
  let angleDeg = 0;
  let offsetX = 0;
  let offsetY = 0;
  let alpha = 1;
  let shadowScale = 1;
  let shadowAlpha = 1;
  let dashTrail = false;
  let stompDust = false;

  // 1. Spawn pop-in (first 10 ticks): elastic rise out of the floor.
  if (mem.age < 10) {
    const p = mem.age / 10;
    const ease = 1 - Math.pow(1 - p, 3);
    const over = Math.sin(p * Math.PI) * 0.22;
    scaleX *= 1.42 - 0.42 * ease - over * 0.5;
    scaleY *= 0.22 + 0.78 * ease + over;
  }

  // 2. Base idle breathing & style-specific locomotion (skipped while frozen).
  const phase = vtick * prof.breathRate + e.id * 2.39996;
  const breath = Math.sin(phase) * prof.breathAmp * (e.enraged ? 1.25 : 1);
  if (!frozen) {
    const s = Math.sin(mem.stride);
    const hop = Math.abs(Math.sin(mem.stride));
    if (prof.style === 'slime') {
      const amp = moving ? prof.strideAmp : prof.breathAmp;
      const wave = Math.sin(mem.stride);
      scaleX *= 1 + wave * amp;
      scaleY *= 1 - wave * amp;
      if (moving) offsetY -= Math.max(0, -wave) * 2.2;
      angleDeg += s * prof.tiltDeg * (moving ? 0.8 : 0.3);
    } else if (prof.style === 'crawl') {
      const amp = moving ? prof.strideAmp : prof.breathAmp;
      const wave = Math.sin(mem.stride);
      scaleX *= 1 + wave * amp;
      scaleY *= 1 - wave * amp * 0.6;
      angleDeg += Math.cos(mem.stride) * prof.tiltDeg * (moving ? 0.9 : 0.35);
    } else if (prof.style === 'hover') {
      const bob = Math.sin(phase * 1.15) * 1.8;
      offsetY -= prof.hoverPx + bob;
      scaleX *= 1 - breath * 0.5;
      scaleY *= 1 + breath * 0.8;
      const bank = moving ? Math.max(-prof.tiltDeg, Math.min(prof.tiltDeg, dx * 4.5)) : 0;
      angleDeg += bank + Math.sin(phase * 0.85) * (prof.tiltDeg * 0.38);
    } else if (prof.style === 'stomp') {
      scaleX *= 1 + breath * 0.7;
      scaleY *= 1 - breath * 0.7;
      if (moving) {
        angleDeg += s * prof.tiltDeg;
        offsetY -= hop * 1.6;
        const impact = Math.max(0, 1 - hop * 3.5);
        scaleX *= 1 + impact * prof.strideAmp * 0.6;
        scaleY *= 1 - impact * prof.strideAmp * 0.5;
        if (Math.floor(mem.stride / Math.PI) !== Math.floor(prevStride / Math.PI)) stompDust = true;
      }
    } else if (prof.style === 'skitter') {
      scaleX *= 1 + breath * 0.6;
      scaleY *= 1 - breath * 0.6;
      if (moving) {
        angleDeg += s * prof.tiltDeg;
        offsetY -= hop * 2.5;
        scaleY *= 1 + (hop - 0.5) * prof.strideAmp;
        scaleX *= 1 - (hop - 0.5) * prof.strideAmp * 0.7;
        if (prof.heavy && Math.floor(mem.stride / Math.PI) !== Math.floor(prevStride / Math.PI)) stompDust = true;
      }
    } else {
      scaleX *= 1 + breath * 0.6;
      scaleY *= 1 - breath * 0.6;
      if (moving) {
        angleDeg += s * prof.tiltDeg;
        offsetY -= hop * 1.8;
      }
    }

    if (e.kind === 'pumpkin') {
      const low = 1 - Math.max(0, e.hp) / (e.maxHp ?? ENEMY.pumpkin.hp);
      const swell = low * (0.12 + 0.08 * Math.sin(vtick * 0.8));
      scaleX *= 1 + swell;
      scaleY *= 1 + swell;
    }

    if (feared) {
      angleDeg += Math.sin(vtick * 1.8 + e.id) * 11;
      offsetX += Math.sin(vtick * 2.4 + e.id) * 0.9;
    }
  } else {
    if ((e.fx?.frozen ?? 0) < 12) offsetX += Math.sin(vtick * 3.5) * 0.8;
  }

  // 3. Wind-up anticipation (boss `tele`, dashers `phase === 1`, shaman blink, or ranged casters right before firing).
  const windingUp = boss
    ? (e.tele ?? 0) > 0 && !holding
    : WINDUP_PHASE[e.kind] === e.phase || (RANGED_CASTERS.has(e.kind) && e.timer > 0 && e.timer <= 10);
  if (windingUp && !frozen) {
    if (e.kind === 'shaman') {
      scaleX *= 0.62 + 0.12 * Math.sin(vtick * 2.5);
      scaleY *= 1.32;
      offsetX += Math.sin(vtick * 3.1) * 1.1;
    } else {
      scaleX *= 1.18;
      scaleY *= 0.82;
      offsetX += Math.sin(vtick * 3.0 + e.id) * (boss ? 1.4 : 0.9);
    }
  }

  // 4. Dash / Lunge stretch + lean + ghostly afterimages.
  const dashing = !frozen && !e.air && (
    (DASH_KINDS.has(e.kind) && e.phase === 2)
    || (boss && speedPxPerSec > 95)
  );
  if (dashing) {
    scaleX *= 1.24;
    scaleY *= 0.80;
    angleDeg += (dx >= 0 ? 1 : -1) * 12;
    if (stepped && tick % 2 === 0) dashTrail = true;
    if (stepped && tick % 3 === 0) stompDust = true;
  }

  // 5. Boss stage-transition gather & roar (`e.hold > 0`).
  if (holding) {
    const pulse = Math.sin(vtick * 0.7);
    const swell = 1.12 + 0.09 * pulse;
    scaleX *= swell;
    scaleY *= swell;
    offsetY -= 3.5 + pulse * 1.2;
    offsetX += Math.sin(vtick * 3.4) * 1.6;
  }

  // 6. Cast / Attack snap-stretch recoil, plus sustained energetic pulsing while a boss channels an attack.
  if (mem.castPulse > 0) {
    const c = mem.castPulse;
    scaleX *= 1 - 0.14 * c;
    scaleY *= 1 + 0.24 * c;
    offsetY -= 1.5 * c;
  }
  const bossAttacking = boss && !frozen && !holding && !e.air && (e.tele ?? 0) === 0 && (e.bs?.t ?? -1) >= 0;
  if (bossAttacking) {
    const ch = Math.sin(vtick * 0.72);
    scaleX *= 1 + 0.08 * ch;
    scaleY *= 1 - 0.08 * ch;
    angleDeg += Math.cos(vtick * 0.45) * 4;
  }

  // 7. Landing slam squash.
  if (mem.landPulse > 0) {
    const l = mem.landPulse;
    scaleX *= 1 + 0.32 * l;
    scaleY *= 1 - 0.26 * l;
  }

  // 8. Hit impact recoil & knockback tilt.
  if (mem.hitPulse > 0) {
    const h = mem.hitPulse * (prof.heavy ? 0.55 : 1);
    scaleX *= 1 + 0.26 * h;
    scaleY *= 1 - 0.22 * h;
    angleDeg += mem.hitSign * 10 * h;
    offsetX += Math.sin(vtick * 3.8) * 0.9 * h;
  }
  if ((e.kx || e.ky) && !boss) {
    const k = Math.max(-14, Math.min(14, (e.kx ?? 0) * 5));
    angleDeg += k;
  }

  // 9. Airborne special cases (Ogre / King leap, Chort hop, submerged Mud).
  const leaps = e.air === true && boss;
  if (leaps) {
    const left = Math.max(0, e.timer) / OGRE_AIR;
    const arc = Math.sin(Math.PI * left);
    offsetY = -40 * arc;
    alpha = 0.38 + 0.4 * (1 - arc);
    scaleX *= 1 - 0.12 * arc;
    scaleY *= 1 + 0.22 * arc;
    shadowScale = 1.6 - 0.6 * left;
    shadowAlpha = 0.65;
  } else if (e.air && e.kind === 'mud') {
    alpha = 0.34;
    scaleX *= 1.18 + 0.08 * Math.sin(vtick * 0.4);
    scaleY *= 0.45;
    shadowAlpha = 0.2;
  } else if (e.air) {
    const progress = 1 - Math.max(0, e.timer) / CHORT_HOP;
    const arc = Math.sin(Math.PI * progress);
    offsetY = -14 * arc;
    scaleX *= 1 - 0.15 * arc;
    scaleY *= 1 + 0.20 * arc;
    shadowScale = 1 - 0.3 * arc;
  } else {
    const lift = Math.max(0, -offsetY);
    shadowScale = Math.max(0.55, Math.min(1.3, (1 - lift / 26) * (0.7 + 0.3 * scaleX)));
    shadowAlpha = Math.max(0.45, 1 - lift / 22);
  }

  // 10. Frame animation speed matches activity & stage.
  let animRate = frozen ? 0 : (moving ? 0.9 + 0.45 * speedRatio : 0.65) * rateScale;
  if (dashing) animRate = Math.max(animRate, 1.8);
  if (windingUp) animRate = Math.max(animRate, 1.5);
  if (holding) animRate = 1.8;

  // 11. Ambient particles (fired only on sim ticks so high-refresh monitors never spam particles).
  const every = prof.ambientEvery ? Math.max(5, Math.round(prof.ambientEvery / (e.lastStand ? 2 : e.enraged ? 1.5 : 1))) : 0;
  const ambient = stepped && !frozen && !e.air && prof.ambientColor !== undefined && every > 0 && ((tick + e.id * 7) % every === 0);

  return {
    scaleX, scaleY, angleDeg, offsetX, offsetY, shadowScale, shadowAlpha, animRate, alpha,
    dashTrail, stompDust, ambient, teleported,
  };
}
