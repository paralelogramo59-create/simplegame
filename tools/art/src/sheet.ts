import fs from 'node:fs';
import gifenc from 'gifenc';
import { blank, type Rgba } from './png';

// gifenc is CommonJS: Node gives it as one default export.
const { GIFEncoder, applyPalette, quantize } = gifenc;

const BG: [number, number, number] = [0x3a, 0x2c, 0x34];

function fill(img: Rgba) {
  for (let i = 0; i < img.width * img.height; i++) img.data.set([...BG, 255], i * 4);
}

/** Draws src onto dst at (x, y), `zoom` x nearest, blending by alpha. */
export function blit(dst: Rgba, src: Rgba, x0: number, y0: number, zoom = 1): void {
  for (let y = 0; y < src.height * zoom; y++) {
    for (let x = 0; x < src.width * zoom; x++) {
      const dx = x0 + x, dy = y0 + y;
      if (dx < 0 || dy < 0 || dx >= dst.width || dy >= dst.height) continue;
      const s = (((y / zoom) | 0) * src.width + ((x / zoom) | 0)) * 4;
      const a = src.data[s + 3] / 255;
      if (a === 0) continue;
      const d = (dy * dst.width + dx) * 4;
      for (let c = 0; c < 3; c++) dst.data[d + c] = Math.round(src.data[s + c] * a + dst.data[d + c] * (1 - a));
      dst.data[d + 3] = 255;
    }
  }
}

/** Every frame in a grid on the dungeon-floor colour, in the given order. */
export function contactSheet(frames: Rgba[], columns = 12, gap = 8): Rgba {
  const cell = Math.max(...frames.map((f) => Math.max(f.width, f.height)));
  const rows = Math.ceil(frames.length / columns);
  const out = blank(gap + columns * (cell + gap), gap + rows * (cell + gap));
  fill(out);
  frames.forEach((f, i) => {
    const cx = gap + (i % columns) * (cell + gap), cy = gap + Math.floor(i / columns) * (cell + gap);
    blit(out, f, cx + ((cell - f.width) >> 1), cy + (cell - f.height));
  });
  return out;
}

/** An animated GIF: each row of `pairs` is one frame of every animation, side by side, at `zoom` x. */
export function writeGif(file: string, columns: Rgba[][], ms: number, zoom = 2): void {
  const cw = Math.max(...columns.flat().map((f) => f.width)) * zoom;
  const ch = Math.max(...columns.flat().map((f) => f.height)) * zoom;
  const W = columns.length * (cw + 16) + 16, H = ch + 32;
  const gif = GIFEncoder();
  const n = Math.max(...columns.map((c) => c.length));
  for (let i = 0; i < n; i++) {
    const frame = blank(W, H);
    fill(frame);
    columns.forEach((col, j) => {
      const f = col[i % col.length];
      blit(frame, f, 16 + j * (cw + 16) + ((cw - f.width * zoom) >> 1), 16 + ch - f.height * zoom, zoom);
    });
    const palette = quantize(frame.data, 256);
    gif.writeFrame(applyPalette(frame.data, palette), W, H, { palette, delay: ms });
  }
  gif.finish();
  fs.writeFileSync(file, gif.bytes());
}
