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
