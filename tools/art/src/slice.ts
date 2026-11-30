import type { Rgba } from './png';

/** Inclusive pixel bounds. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Alpha above this counts as a visible pixel (generated images have soft, faint fringes). */
const VISIBLE_ALPHA = 40;

const visible = (img: Rgba, x: number, y: number) => img.data[(y * img.width + x) * 4 + 3] > VISIBLE_ALPHA;

/** The frames of a strip, left to right: runs of non-empty columns at least minWidth wide, with their visible bounds. */
export function sliceStrip(img: Rgba, minWidth = 20): Box[] {
  const filled: boolean[] = [];
  for (let x = 0; x < img.width; x++) {
    let any = false;
    for (let y = 0; y < img.height && !any; y++) any = visible(img, x, y);
    filled.push(any);
  }
  const boxes: Box[] = [];
  let start = -1;
  for (let x = 0; x <= img.width; x++) {
    const f = x < img.width && filled[x];
    if (f && start < 0) start = x;
    if (!f && start >= 0) {
      if (x - start >= minWidth) {
        let y0 = img.height, y1 = -1;
        for (let y = 0; y < img.height; y++) {
          for (let c = start; c < x; c++) {
            if (visible(img, c, y)) {
              y0 = Math.min(y0, y);
              y1 = Math.max(y1, y);
            }
          }
        }
        boxes.push({ x0: start, y0, x1: x - 1, y1 });
      }
      start = -1;
    }
  }
  return boxes;
}

/** One block holding n pieces drawn edge to edge (seamless tiles), cut into n equal boxes. */
export function splitEven(b: Box, n: number): Box[] {
  const w = (b.x1 - b.x0 + 1) / n;
  return Array.from({ length: n }, (_, i) => ({
    x0: b.x0 + Math.round(i * w),
    y0: b.y0,
    x1: b.x0 + Math.round((i + 1) * w) - 1,
    y1: b.y1,
  }));
}

/** Union of the visible pixels of same-size frames. */
export function visibleBounds(frames: Rgba[]): Box {
  const b: Box = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
  for (const f of frames) {
    for (let y = 0; y < f.height; y++) {
      for (let x = 0; x < f.width; x++) {
        if (!visible(f, x, y)) continue;
        b.x0 = Math.min(b.x0, x);
        b.y0 = Math.min(b.y0, y);
        b.x1 = Math.max(b.x1, x);
        b.y1 = Math.max(b.y1, y);
      }
    }
  }
  return b;
}
