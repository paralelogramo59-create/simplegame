import { describe, it, expect } from 'vitest';
import { blank, type Rgba } from '../src/png';
import { sliceStrip, visibleBounds } from '../src/slice';
import { fitFrames } from '../src/fit';
import { stabilize } from '../src/stabilize';
import { packAtlas } from '../src/pack';

const px = (img: Rgba, x: number, y: number, rgba: [number, number, number, number]) => img.data.set(rgba, (y * img.width + x) * 4);
const rect = (img: Rgba, x0: number, y0: number, w: number, h: number, rgba: [number, number, number, number] = [200, 50, 50, 255]) => {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) px(img, x, y, rgba);
};
const alphaAt = (img: Rgba, x: number, y: number) => img.data[(y * img.width + x) * 4 + 3];

describe('sliceStrip', () => {
  it('finds each frame of a strip, left to right, with its visible bounds', () => {
    const strip = blank(400, 120);
    [10, 110, 210, 310].forEach((x, i) => rect(strip, x, 20 + i, 60, 80 - i));
    const boxes = sliceStrip(strip);
    expect(boxes).toHaveLength(4);
    expect(boxes[0]).toEqual({ x0: 10, y0: 20, x1: 69, y1: 99 });
    expect(boxes[3].x0).toBe(310);
  });
  it('ignores specks narrower than a frame', () => {
    const strip = blank(200, 50);
    rect(strip, 10, 10, 40, 30);
    rect(strip, 120, 10, 3, 3);
    expect(sliceStrip(strip)).toHaveLength(1);
  });
});

describe('visibleBounds', () => {
  it('is the union of visible pixels over the frames', () => {
    const a = blank(16, 23), b = blank(16, 23);
    rect(a, 3, 5, 8, 18);
    rect(b, 2, 7, 9, 16);
    expect(visibleBounds([a, b])).toEqual({ x0: 2, y0: 5, x1: 10, y1: 22 });
  });
});

const bounds = (f: Rgba) => {
  let x0 = f.width, x1 = -1, y0 = f.height, y1 = -1;
  for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) if (alphaAt(f, x, y) > 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1 };
};

describe('fitFrames', () => {
  // Two drawn frames (100 and 80 tall); the originals: frame 0 76 texels tall on row 91,
  // frame 1 raised (a hop) — 60 texels tall, feet on row 83.
  const strip = blank(400, 200);
  rect(strip, 10, 20, 60, 100);
  rect(strip, 110, 40, 60, 80);
  const boxes = sliceStrip(strip);
  const originals = [{ x0: 8, y0: 16, x1: 55, y1: 91 }, { x0: 8, y0: 24, x1: 55, y1: 83 }];
  const frames = fitFrames(strip, boxes, { width: 64, height: 92, originals });
  it('outputs frames of the target size', () => {
    expect(frames.map((f) => [f.width, f.height])).toEqual([[64, 92], [64, 92]]);
  });
  it('stands each frame on its own original feet row, so hops are kept', () => {
    expect(bounds(frames[0]).y1).toBe(91);
    expect(bounds(frames[1]).y1).toBe(83);
  });
  it('uses one scale for all frames, from the frames own original heights (a raised frame does not inflate the rest)', () => {
    const b0 = bounds(frames[0]), b1 = bounds(frames[1]);
    expect(b0.y1 - b0.y0 + 1).toBe(76);
    expect(Math.abs(b1.y1 - b1.y0 + 1 - 61)).toBeLessThanOrEqual(1);
  });
  it('never cuts a drawing off: one wider than the frame is shrunk to fit, inside the frame', () => {
    const wide = blank(400, 100);
    rect(wide, 10, 10, 300, 60);
    const [f] = fitFrames(wide, sliceStrip(wide), { width: 64, height: 92, originals: [{ x0: 20, y0: 40, x1: 43, y1: 91 }] });
    const b = bounds(f);
    expect(b.x0).toBeGreaterThanOrEqual(0);
    expect(b.x1).toBeLessThanOrEqual(63);
    expect(b.x1 - b.x0 + 1).toBeGreaterThanOrEqual(62);
  });
  it('has only fully opaque or fully transparent pixels', () => {
    for (const f of frames) for (let i = 3; i < f.data.length; i += 4) expect([0, 255]).toContain(f.data[i]);
  });
});

describe('stabilize', () => {
  it('copies frame 0 where the original frames did not change, and keeps what moved', () => {
    const old0 = blank(2, 1), old1 = blank(2, 1);
    px(old0, 0, 0, [1, 1, 1, 255]); px(old1, 0, 0, [1, 1, 1, 255]);
    px(old0, 1, 0, [9, 9, 9, 255]); px(old1, 1, 0, [5, 5, 5, 255]);
    const new0 = blank(8, 4), new1 = blank(8, 4);
    rect(new0, 0, 0, 8, 4, [100, 0, 0, 255]);
    rect(new1, 0, 0, 8, 4, [0, 100, 0, 255]);
    const [, out1] = stabilize([new0, new1], [old0, old1], 4);
    expect([...out1.data.slice(0, 4)]).toEqual([100, 0, 0, 255]);
    expect([...out1.data.slice((0 * 8 + 5) * 4, (0 * 8 + 5) * 4 + 4)]).toEqual([0, 100, 0, 255]);
  });
});

describe('packAtlas', () => {
  const frames = [
    { name: 'a', img: blank(64, 92) }, { name: 'b', img: blank(128, 144) },
    { name: 'c', img: blank(28, 28) }, { name: 'd', img: blank(64, 64) },
  ];
  it('places every frame once, without overlaps, at its own size', () => {
    const { json, png } = packAtlas(frames);
    expect(Object.keys(json.frames).sort()).toEqual(['a', 'b', 'c', 'd']);
    const rects = Object.entries(json.frames).map(([, f]) => f.frame);
    for (const [i, r] of rects.entries()) {
      expect(r.x + r.w).toBeLessThanOrEqual(png.width);
      expect(r.y + r.h).toBeLessThanOrEqual(png.height);
      for (const s of rects.slice(i + 1)) expect(r.x + r.w <= s.x || s.x + s.w <= r.x || r.y + r.h <= s.y || s.y + s.h <= r.y).toBe(true);
    }
    expect(json.frames.b.frame).toMatchObject({ w: 128, h: 144 });
    expect(json.meta.size).toEqual({ w: png.width, h: png.height });
  });
  it('refuses an atlas larger than the limit', () => {
    expect(() => packAtlas([{ name: 'huge', img: blank(300, 300) }], 2, 256)).toThrow();
  });
});

describe('removeBackground', () => {
  it('clears a flat background connected to the border and keeps the sprite, even its light pixels inside', async () => {
    const { removeBackground } = await import('../src/background');
    const img = blank(40, 30);
    rect(img, 0, 0, 40, 30, [250, 250, 248, 255]);
    rect(img, 10, 5, 20, 20, [20, 20, 20, 255]);
    rect(img, 15, 10, 10, 10, [250, 250, 248, 255]);
    const out = removeBackground(img);
    expect(alphaAt(out, 0, 0)).toBe(0);
    expect(alphaAt(out, 39, 29)).toBe(0);
    expect(alphaAt(out, 10, 5)).toBe(255);
    expect(alphaAt(out, 20, 15)).toBe(255);
  });
  it('leaves an image that already has a transparent border alone', async () => {
    const { removeBackground } = await import('../src/background');
    const img = blank(10, 10);
    rect(img, 3, 3, 4, 4);
    expect(removeBackground(img).data).toEqual(img.data);
  });
});

describe('fitExact (tiles)', () => {
  it('stretches a slice to fill exactly the original visible box, so tiles keep their place and meet their neighbours', async () => {
    const { fitExact } = await import('../src/fit');
    const strip = blank(100, 60);
    rect(strip, 10, 5, 50, 40);
    const [box] = sliceStrip(strip);
    const out = fitExact(strip, box, { width: 64, height: 64, visible: { x0: 0, y0: 16, x1: 15, y1: 63 } });
    expect(alphaAt(out, 0, 16)).toBe(255);
    expect(alphaAt(out, 15, 63)).toBe(255);
    expect(alphaAt(out, 16, 40)).toBe(0);
    expect(alphaAt(out, 5, 15)).toBe(0);
  });
});

describe('splitEven', () => {
  it('splits one joined block into n equal boxes, left to right', async () => {
    const { splitEven } = await import('../src/slice');
    expect(splitEven({ x0: 10, y0: 5, x1: 109, y1: 24 }, 4)).toEqual([
      { x0: 10, y0: 5, x1: 34, y1: 24 }, { x0: 35, y0: 5, x1: 59, y1: 24 },
      { x0: 60, y0: 5, x1: 84, y1: 24 }, { x0: 85, y0: 5, x1: 109, y1: 24 },
    ]);
  });
});

describe('fitIcon', () => {
  it('scales an icon uniformly to fit the square minus the margin, centred', async () => {
    const { fitIcon } = await import('../src/fit');
    const sheet = blank(300, 100);
    rect(sheet, 20, 10, 200, 50);
    const [box] = sliceStrip(sheet);
    const out = fitIcon(sheet, box, 64, 4);
    expect([out.width, out.height]).toEqual([64, 64]);
    let x0 = 64, x1 = -1, y0 = 64, y1 = -1;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (alphaAt(out, x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    expect([x0, x1]).toEqual([4, 59]);
    expect(y1 - y0 + 1).toBe(14);
    expect(Math.abs((y0 + y1) / 2 - 31.5)).toBeLessThanOrEqual(1);
  });
});
