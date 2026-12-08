import { describe, it, expect } from 'vitest';
import { blank, type Rgba } from '../src/png';
import { fitRawIcon } from '../src/fit';
import { removeBackground, removeChromaBackground } from '../src/background';
import { visibleBounds } from '../src/slice';
import { iconPrompt } from '../src/horde';

const alphaAt = (img: Rgba, x: number, y: number) => img.data[(y * img.width + x) * 4 + 3];
const GREEN: [number, number, number] = [70, 190, 90];
const SHADOW: [number, number, number] = [40, 120, 55];

function fill(img: Rgba, x0: number, y0: number, x1: number, y1: number, [r, g, b]: [number, number, number]) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data.set([r, g, b, 255], (y * img.width + x) * 4);
}

/** What the model draws: a slightly noisy flat green background, a red block with a green window in it, and a darker green shadow on the ground under the block. */
function rawIcon(background = GREEN, shadow = SHADOW, window = GREEN): Rgba {
  const img = blank(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n = ((x * 7 + y * 13) % 9) - 4;
      img.data.set([background[0] + n, background[1] + n, background[2] + n, 255], (y * 512 + x) * 4);
    }
  }
  fill(img, 150, 380, 360, 430, shadow);
  fill(img, 180, 100, 330, 400, [200, 40, 40]);
  fill(img, 220, 200, 290, 260, window);
  return img;
}

describe('iconPrompt', () => {
  it('carries the description whole, since the model follows long ones', () => {
    const description = 'a dented aluminum pressure cooker with a black handle, a jet of white steam shooting from the little valve on top';
    expect(iconPrompt(description)).toContain(`icon of ${description}.`);
  });
  it('asks for the flat green background the pipeline clears, and for no text', () => {
    const p = iconPrompt('a spoon');
    expect(p).toContain('plain flat solid green background');
    expect(p).toContain('no text');
  });
});

describe('removeChromaBackground', () => {
  it('clears the ground shadow the plain colour match leaves behind', () => {
    // At pixel (255, 410) there is only shadow, below the block.
    expect(alphaAt(removeBackground(rawIcon()), 255, 410)).toBe(255);
    expect(alphaAt(removeChromaBackground(rawIcon()), 255, 410)).toBe(0);
  });
  it('clears a ground shadow whose hue drifted toward cyan, as the model paints it', () => {
    expect(alphaAt(removeChromaBackground(rawIcon(GREEN, [45, 105, 90])), 255, 410)).toBe(0);
  });
  it('clears the shadow on a pale green background as well', () => {
    const cleared = removeChromaBackground(rawIcon([135, 180, 128], [48, 80, 60]));
    expect(alphaAt(cleared, 255, 410)).toBe(0);
    expect(alphaAt(cleared, 20, 20)).toBe(0);
    expect(alphaAt(cleared, 255, 230)).toBe(255);
  });
  it('keeps an object painted in the same teal as such a shadow, because its outline closes it in', () => {
    const img = rawIcon(GREEN, [45, 105, 90]);
    fill(img, 100, 100, 140, 140, [10, 20, 15]);
    fill(img, 104, 104, 136, 136, [45, 105, 90]);
    expect(alphaAt(removeChromaBackground(img), 120, 120)).toBe(255);
  });
  it('keeps a green part closed in by the object, when it is not the screen colour', () => {
    expect(alphaAt(removeChromaBackground(rawIcon(GREEN, SHADOW, [50, 160, 70])), 255, 230)).toBe(255);
  });
  it('clears a gap the object closes in (inside a ring, a loop) that shows the screen', () => {
    const cleared = removeChromaBackground(rawIcon());
    expect(alphaAt(cleared, 255, 230)).toBe(0);
    expect(alphaAt(cleared, 200, 150)).toBe(255);
  });
  it('clears the shadow that lies against a cleared gap, inside a ring', () => {
    const img = rawIcon();
    fill(img, 220, 200, 290, 215, [45, 105, 90]);
    const cleared = removeChromaBackground(img);
    expect(alphaAt(cleared, 255, 207)).toBe(0);
    expect(alphaAt(cleared, 255, 230)).toBe(0);
  });
  it('keeps green paint behind the outline of a gap, though the gap is cleared', () => {
    const img = rawIcon();
    fill(img, 220, 200, 290, 215, [10, 20, 15]);
    fill(img, 220, 215, 290, 240, [50, 160, 70]);
    fill(img, 220, 240, 290, 246, [10, 20, 15]);
    const cleared = removeChromaBackground(img);
    expect(alphaAt(cleared, 255, 207)).toBe(255);
    expect(alphaAt(cleared, 255, 228)).toBe(255);
    expect(alphaAt(cleared, 255, 252)).toBe(0);
  });
  it('leaves a speck of screen colour inside the object alone', () => {
    const img = rawIcon();
    fill(img, 300, 150, 304, 154, GREEN);
    expect(alphaAt(removeChromaBackground(img), 301, 151)).toBe(255);
  });
  it('treats a grey background like removeBackground does', () => {
    const grey = rawIcon([150, 150, 150]);
    expect(removeChromaBackground(grey).data).toEqual(removeBackground(grey).data);
  });
});

describe('fitRawIcon', () => {
  const icon = fitRawIcon(rawIcon(GREEN, SHADOW, [50, 160, 70]), 64);

  it('makes a square of the asked size with the background gone', () => {
    expect(icon.width).toBe(64);
    expect(icon.height).toBe(64);
    for (const [x, y] of [[0, 0], [63, 0], [0, 63], [63, 63]]) expect(alphaAt(icon, x, y)).toBe(0);
  });

  it('keeps the object, not its shadow, inside the margin (the outline takes one texel of it), centred', () => {
    const b = visibleBounds([icon]);
    expect(b.x0).toBeGreaterThanOrEqual(3);
    expect(b.y0).toBeGreaterThanOrEqual(3);
    expect(b.x1).toBeLessThanOrEqual(60);
    expect(b.y1).toBeLessThanOrEqual(60);
    expect(Math.abs((b.x0 + b.x1) / 2 - 31.5)).toBeLessThanOrEqual(1);
    expect(Math.abs((b.y0 + b.y1) / 2 - 31.5)).toBeLessThanOrEqual(1);
    // The block is 150 wide and 300 tall: a shadow left in would make the icon wider than half its height.
    expect((b.x1 - b.x0 + 1) / (b.y1 - b.y0 + 1)).toBeCloseTo(0.5, 1);
  });

  it('does not eat the light part inside the object', () => {
    expect(alphaAt(icon, 32, 28)).toBe(255);
  });

  it('draws a one texel dark outline around the object and nowhere else', () => {
    const b = visibleBounds([icon]);
    const at = (x: number, y: number) => Array.from(icon.data.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4));
    expect(at(b.x0, 32)).toEqual([24, 16, 22, 255]);
    expect(at(b.x1, 32)).toEqual([24, 16, 22, 255]);
    expect(at(b.x0 - 1, 32)[3]).toBe(0);
    expect(at(32, 32)).not.toEqual([24, 16, 22, 255]);
  });
});
