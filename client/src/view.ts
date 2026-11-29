/** The world is 256 x 144 game pixels; the canvas renders it 4x so text and UI get real pixels. */
export const WORLD_W = 256;
export const WORLD_H = 144;
export const ZOOM = 4;
export const VIEW_W = WORLD_W * ZOOM;
export const VIEW_H = WORLD_H * ZOOM;

export const UI_FONT = '"Trebuchet MS", Verdana, sans-serif';

export const uiText = (size: number, color = '#ffe08a') => ({
  fontFamily: UI_FONT,
  fontStyle: 'bold',
  fontSize: `${size}px`,
  color,
  stroke: '#1b1420',
  strokeThickness: Math.max(4, Math.round(size / 6)),
});

/** Where the room sits in the world (world px) and its size in 16 px tiles. */
const ROOM_LEFT = 8;
const ROOM_COLS = 15;
const ROOM_ROWS = 9;
const TILE_PX = 16;
/** Outer wall drawn around the room, in tiles, so wide or tall screens show dungeon, not bars. */
const BACKDROP_COLS = 6;
const BACKDROP_ROWS = 4;

/**
 * Camera scroll that keeps the 1024x576 design area centred on a canvas of any size.
 * The scale mode expands the canvas to fill the screen; UI is laid out in design space.
 */
export function uiScroll(width: number, height: number): { x: number; y: number } {
  // Whole pixels keep text crisp; EXPAND can produce fractional canvas sizes.
  return { x: Math.round((VIEW_W - width) / 2), y: Math.round((VIEW_H - height) / 2) };
}

/** Top-left corners (world px) of the outer wall tiles around the room. */
export function backdropTiles(): { x: number; y: number }[] {
  const tiles: { x: number; y: number }[] = [];
  for (let r = -BACKDROP_ROWS; r < ROOM_ROWS + BACKDROP_ROWS; r++) {
    for (let c = -BACKDROP_COLS; c < ROOM_COLS + BACKDROP_COLS; c++) {
      if (r >= 0 && r < ROOM_ROWS && c >= 0 && c < ROOM_COLS) continue;
      tiles.push({ x: ROOM_LEFT + c * TILE_PX, y: r * TILE_PX });
    }
  }
  return tiles;
}

/** Overlays and shades reach this far beyond the design area, to cover any canvas size. */
export const BLEED = 800;

type Camera = import('phaser').Cameras.Scene2D.Camera;
type Scene = import('phaser').Scene;

/**
 * Sizes a scene's cameras to the whole canvas, now and whenever the screen changes:
 * the zoomed world camera keeps the room centred; the UI camera scrolls so the
 * 1024x576 design area stays centred and the rest of the screen is usable around it.
 */
export function fitCameras(scene: Scene, world: Camera | null, ui: Camera): void {
  const fit = () => {
    const { width, height } = scene.scale;
    if (world) world.setSize(width, height).centerOn(WORLD_W / 2, WORLD_H / 2);
    const scroll = uiScroll(width, height);
    ui.setSize(width, height).setScroll(scroll.x, scroll.y);
  };
  fit();
  scene.scale.on('resize', fit);
  scene.events.once('shutdown', () => scene.scale.off('resize', fit));
}

/** Radius of the bullet orb texture, in world px. */
const ORB_RADIUS = 3.5;

/** Scale for a bullet's orb: drawn a little bigger than its hit circle so shots read on a phone. */
export function orbScale(radius: number): number {
  return (radius + 1.5) / ORB_RADIUS;
}
