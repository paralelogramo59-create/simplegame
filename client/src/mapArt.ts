/**
 * Procedural 16×16 pixel textures for the interactive room tiles (barrels, water, oil, cobwebs,
 * flame vents, teleport runes, warding totems, cracked-rock fissures and scorched floor marks).
 * Made once per scene at world-pixel scale, matching the dungeon's dark outline palette without
 * bloating the 2048×2048 sprite atlas.
 */
import Phaser from 'phaser';

type Painter = (ctx: CanvasRenderingContext2D) => void;

const px = (ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w = 1, h = 1): void => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

function makeTex(scene: Phaser.Scene, key: string, draw: Painter): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, 16, 16);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, 16, 16);
  draw(ctx);
  tex.refresh();
}

/** Explosive red iron-banded barrel / botijão. */
function drawBarrel(ctx: CanvasRenderingContext2D): void {
  px(ctx, '#1c1424', 3, 1, 10, 14);
  px(ctx, '#1c1424', 2, 3, 12, 10);
  px(ctx, '#a82c24', 4, 2, 8, 12);
  px(ctx, '#c83a2e', 3, 4, 10, 8);
  px(ctx, '#e25a40', 4, 4, 3, 8);
  // Top rim & cap
  px(ctx, '#7a1c18', 4, 2, 8, 2);
  px(ctx, '#565a68', 6, 1, 4, 2);
  // Iron bands
  px(ctx, '#3e4250', 3, 5, 10, 1);
  px(ctx, '#686e82', 4, 5, 3, 1);
  px(ctx, '#3e4250', 3, 10, 10, 1);
  px(ctx, '#686e82', 4, 10, 3, 1);
  // Flame danger emblem
  px(ctx, '#ffce48', 7, 6, 2, 4);
  px(ctx, '#ff7a20', 6, 7, 4, 2);
  px(ctx, '#fff6c8', 7, 7, 1, 2);
}

/** Shallow sewer water puddle with soft teal ripple highlights. */
function drawWater(ctx: CanvasRenderingContext2D): void {
  px(ctx, 'rgba(30, 105, 150, 0.62)', 1, 2, 14, 12);
  px(ctx, 'rgba(30, 105, 150, 0.62)', 2, 1, 12, 14);
  px(ctx, 'rgba(54, 150, 198, 0.55)', 2, 3, 12, 10);
  px(ctx, 'rgba(130, 220, 255, 0.65)', 3, 5, 4, 1);
  px(ctx, 'rgba(130, 220, 255, 0.65)', 9, 9, 4, 1);
  px(ctx, 'rgba(180, 240, 255, 0.7)', 5, 11, 3, 1);
}

/** Glossy dark oil slick with iridescent sheen. */
function drawOil(ctx: CanvasRenderingContext2D): void {
  px(ctx, 'rgba(20, 14, 28, 0.85)', 2, 1, 12, 14);
  px(ctx, 'rgba(20, 14, 28, 0.85)', 1, 2, 14, 12);
  px(ctx, 'rgba(42, 30, 58, 0.85)', 3, 3, 10, 10);
  px(ctx, 'rgba(110, 82, 160, 0.75)', 4, 4, 4, 2);
  px(ctx, 'rgba(72, 165, 175, 0.65)', 9, 8, 3, 2);
  px(ctx, 'rgba(180, 140, 230, 0.6)', 5, 10, 2, 1);
}

/** Dusty cellar cobweb stretched across corners. */
function drawWeb(ctx: CanvasRenderingContext2D): void {
  const c = 'rgba(230, 226, 238, 0.65)';
  const d = 'rgba(180, 176, 194, 0.45)';
  for (let i = 0; i < 16; i++) {
    px(ctx, c, i, i, 1, 1);
    px(ctx, c, 15 - i, i, 1, 1);
  }
  px(ctx, d, 0, 7, 16, 1);
  px(ctx, d, 7, 0, 1, 16);
  px(ctx, c, 4, 2, 8, 1);
  px(ctx, c, 4, 13, 8, 1);
  px(ctx, c, 2, 4, 1, 8);
  px(ctx, c, 13, 4, 1, 8);
  px(ctx, c, 5, 5, 6, 1);
  px(ctx, c, 5, 10, 6, 1);
}

/** Rhythmic forge flame vent in 4 stages (0 idle, 1 warm, 2 warning, 3 erupting). */
function drawVent(ctx: CanvasRenderingContext2D, stage: 0 | 1 | 2 | 3): void {
  px(ctx, '#1c1424', 1, 1, 14, 14);
  px(ctx, '#46424e', 2, 2, 12, 12);
  const slot = stage === 0 ? '#18101c' : stage === 1 ? '#8a3418' : stage === 2 ? '#ff8a24' : '#ffe868';
  for (const row of [4, 7, 10]) px(ctx, slot, 3, row, 10, 2);
  px(ctx, '#686272', 2, 2, 12, 1);
  if (stage === 2) {
    px(ctx, '#ffd24a', 5, 4, 6, 1);
    px(ctx, '#ffd24a', 4, 7, 8, 1);
  } else if (stage === 3) {
    px(ctx, '#ff4818', 2, 2, 12, 12);
    px(ctx, '#ff9a24', 3, 3, 10, 10);
    px(ctx, '#ffe860', 5, 4, 6, 8);
    px(ctx, '#fffbe0', 6, 5, 4, 5);
  }
}

/** Glowing arcane teleport rune (Biblioteca). */
function drawRune(ctx: CanvasRenderingContext2D): void {
  px(ctx, 'rgba(60, 26, 110, 0.72)', 2, 2, 12, 12);
  // Outer ring
  px(ctx, '#b86cff', 4, 1, 8, 1);
  px(ctx, '#b86cff', 4, 14, 8, 1);
  px(ctx, '#b86cff', 1, 4, 1, 8);
  px(ctx, '#b86cff', 14, 4, 1, 8);
  px(ctx, '#b86cff', 2, 2, 2, 2);
  px(ctx, '#b86cff', 12, 2, 2, 2);
  px(ctx, '#b86cff', 2, 12, 2, 2);
  px(ctx, '#b86cff', 12, 12, 2, 2);
  // Inner diamond glyph
  px(ctx, '#ffe27a', 7, 4, 2, 8);
  px(ctx, '#ffe27a', 4, 7, 8, 2);
  px(ctx, '#ffffff', 7, 7, 2, 2);
}

/** Standing warding tome / crystal totem (Biblioteca). */
function drawTotem(ctx: CanvasRenderingContext2D): void {
  // Pedestal base
  px(ctx, '#1c1424', 3, 10, 10, 6);
  px(ctx, '#5e5672', 4, 11, 8, 4);
  px(ctx, '#82789a', 4, 11, 8, 1);
  // Floating arcane crystal / ward book
  px(ctx, '#1c1424', 4, 1, 8, 9);
  px(ctx, '#2c7eb8', 5, 2, 6, 7);
  px(ctx, '#6cd8ff', 6, 3, 4, 5);
  px(ctx, '#e8fbff', 7, 4, 2, 3);
  // Gold binding corners
  px(ctx, '#f2c14e', 5, 2, 1, 1);
  px(ctx, '#f2c14e', 10, 2, 1, 1);
  px(ctx, '#f2c14e', 5, 8, 1, 1);
  px(ctx, '#f2c14e', 10, 8, 1, 1);
}

/** Subtle blue-gold glowing fissure overlay for a cracked/tinted rock. */
function drawCrackedOverlay(ctx: CanvasRenderingContext2D): void {
  px(ctx, '#1c1424', 5, 4, 2, 3);
  px(ctx, '#1c1424', 7, 6, 3, 2);
  px(ctx, '#1c1424', 9, 8, 2, 3);
  px(ctx, '#6cd8ff', 6, 4, 1, 3);
  px(ctx, '#6cd8ff', 7, 6, 3, 1);
  px(ctx, '#a8ecff', 9, 7, 1, 3);
  px(ctx, '#ffe88a', 7, 6, 1, 1);
  px(ctx, '#ffe88a', 10, 9, 1, 1);
}

/** Faint scorched mark left after burning a cobweb or igniting an oil slick. */
function drawSoot(ctx: CanvasRenderingContext2D): void {
  px(ctx, 'rgba(18, 12, 22, 0.42)', 3, 4, 10, 8);
  px(ctx, 'rgba(18, 12, 22, 0.3)', 5, 3, 6, 10);
  px(ctx, 'rgba(12, 8, 16, 0.45)', 5, 6, 5, 4);
}

export function makeMapTextures(scene: Phaser.Scene): void {
  makeTex(scene, 'tile_barrel', drawBarrel);
  makeTex(scene, 'tile_water', drawWater);
  makeTex(scene, 'tile_oil', drawOil);
  makeTex(scene, 'tile_web', drawWeb);
  makeTex(scene, 'tile_vent_0', (c) => drawVent(c, 0));
  makeTex(scene, 'tile_vent_1', (c) => drawVent(c, 1));
  makeTex(scene, 'tile_vent_2', (c) => drawVent(c, 2));
  makeTex(scene, 'tile_vent_3', (c) => drawVent(c, 3));
  makeTex(scene, 'tile_rune', drawRune);
  makeTex(scene, 'tile_totem', drawTotem);
  makeTex(scene, 'tile_cracked_rock', drawCrackedOverlay);
  makeTex(scene, 'tile_soot', drawSoot);
}
