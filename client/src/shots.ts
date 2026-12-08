import { ITEMS, type BulletLook, type ItemId } from '@simplegame/shared';

/** The boss colours of a monster's bullet: the enemy glob repainted (see makeBulletTexture). */
export type BulletTheme = Exclude<BulletLook, 'dart'>;

/** What a shot looks like: the default orb, the enemy glob (in a boss colour or not), or the look of an item. */
export type ShotLook =
  | 'default' | 'enemy' | 'sauce' | 'pebble' | 'grape' | 'tooth' | 'brick' | 'marble' | 'gum' | 'eye' | 'skewer' | 'dart'
  | 'firecracker' | 'slipper' | 'ghost' | BulletTheme;

/** Every look in the atlas, each a 28x28 frame. */
export const SHOT_LOOKS: ShotLook[] = [
  'default', 'enemy', 'sauce', 'pebble', 'grape', 'tooth', 'brick', 'marble', 'gum', 'eye', 'skewer', 'dart',
  'firecracker', 'slipper', 'ghost',
];

/** The items that change how your shots look. */
export const SHOT_LOOK: Partial<Record<ItemId, ShotLook>> = {
  pimenta: 'sauce',
  estilingue: 'pebble',
  trevo: 'grape',
  agulha: 'tooth',
  bigorna: 'brick',
  lupa: 'marble',
  ricochete: 'gum',
  teleguiado: 'eye',
  arco: 'skewer',
  bomba: 'firecracker',
  bumerangue: 'slipper',
  lencol: 'ghost',
};

/**
 * The look of the last shot-changing item in pick order, or the default orb. A firecracker,
 * slipper or ghost shot (the build's newest shot item) keeps its own look: it says what the
 * shot does.
 */
export function shotLook(items: readonly string[]): ShotLook {
  for (let i = items.length - 1; i >= 0; i--) {
    const shot = ITEMS[items[i] as ItemId]?.shot;
    if (!shot) continue;
    const own = SHOT_LOOK[items[i] as ItemId];
    if (own) return own;
    break;
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const look = SHOT_LOOK[items[i] as ItemId];
    if (look) return look;
  }
  return 'default';
}

/** Long shots turn to face where they fly; round ones don't. */
export function rotates(look: ShotLook): boolean {
  return look === 'tooth' || look === 'skewer' || look === 'dart' || look === 'firecracker' || look === 'slipper';
}

export function shotFrame(look: ShotLook): string {
  return `shot_${look}`;
}

type Rgb = readonly [number, number, number];
/** Each boss colour from its shadow through its middle to its highlight. */
export const RAMPS: Record<BulletTheme, readonly [Rgb, Rgb, Rgb]> = {
  ember: [[110, 24, 10], [226, 84, 24], [255, 190, 80]],
  slime: [[28, 90, 34], [88, 200, 56], [200, 245, 110]],
  bone: [[110, 98, 80], [214, 204, 176], [255, 250, 226]],
  ink: [[18, 22, 64], [52, 64, 160], [128, 150, 240]],
  gold: [[120, 76, 0], [232, 172, 0], [255, 240, 130]],
  ice: [[24, 84, 150], [94, 192, 240], [226, 250, 255]],
};

/** How light a pixel of the enemy glob is at its outline (and darker: it stays) and at its brightest. */
const OUTLINE_LIGHT = 0.12;
const HIGHLIGHT_LIGHT = 0.42;

/**
 * Repaints a picture (RGBA) in a ramp: pixels as dark as an outline stay, every other pixel takes the
 * ramp colour for how light it was, so the shading carries over from the original.
 */
export function repaint(rgba: Uint8ClampedArray, ramp: readonly [Rgb, Rgb, Rgb]): void {
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) continue;
    const light = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 255;
    if (light < OUTLINE_LIGHT) continue;
    const t = Math.min(1, (light - OUTLINE_LIGHT) / (HIGHLIGHT_LIGHT - OUTLINE_LIGHT));
    const from = t < 0.5 ? ramp[0] : ramp[1], to = t < 0.5 ? ramp[1] : ramp[2], k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
    for (let c = 0; c < 3; c++) rgba[i + c] = Math.round(from[c] + (to[c] - from[c]) * k);
  }
}

/** The looks of a monster's bullet: they all live in one texture of their own, so a screen full of them is drawn in one go. */
export const BULLET_LOOKS: readonly ShotLook[] = ['enemy', 'dart', ...(Object.keys(RAMPS) as BulletTheme[])];
export const isBulletLook = (look: ShotLook): boolean => BULLET_LOOKS.includes(look);
