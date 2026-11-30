import { blank, type Rgba } from './png';

export interface AtlasFrame {
  frame: { x: number; y: number; w: number; h: number };
  rotated: false;
  trimmed: false;
  spriteSourceSize: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
}

export interface AtlasJson {
  frames: Record<string, AtlasFrame>;
  meta: { image: string; size: { w: number; h: number }; scale: string };
}

interface Placed {
  name: string;
  img: Rgba;
  x: number;
  y: number;
}

/** Shelf placement at a given width; null when a frame is wider than the atlas. */
function place(frames: { name: string; img: Rgba }[], width: number, padding: number): { placed: Placed[]; height: number } | null {
  let x = padding;
  let y = padding;
  let shelf = 0;
  const placed: Placed[] = [];
  for (const f of frames) {
    if (f.img.width + 2 * padding > width) return null;
    if (x + f.img.width + padding > width) {
      x = padding;
      y += shelf + padding;
      shelf = 0;
    }
    placed.push({ ...f, x, y });
    x += f.img.width + padding;
    shelf = Math.max(shelf, f.img.height);
  }
  return { placed, height: y + shelf + padding };
}

/** Packs frames (tallest first, then by name, so the result is stable) into one atlas of at most maxSize square. */
export function packAtlas(frames: { name: string; img: Rgba }[], padding = 2, maxSize = 2048): { png: Rgba; json: AtlasJson } {
  const sorted = [...frames].sort((a, b) => b.img.height - a.img.height || a.name.localeCompare(b.name));
  for (let width = 256; width <= maxSize; width *= 2) {
    const fit = place(sorted, width, padding);
    if (!fit || fit.height > maxSize) continue;
    const png = blank(width, fit.height);
    const json: AtlasJson = { frames: {}, meta: { image: 'atlas.png', size: { w: width, h: fit.height }, scale: '1' } };
    for (const p of fit.placed) {
      for (let y = 0; y < p.img.height; y++) {
        png.data.set(p.img.data.subarray(y * p.img.width * 4, (y + 1) * p.img.width * 4), ((p.y + y) * width + p.x) * 4);
      }
      const w = p.img.width;
      const h = p.img.height;
      json.frames[p.name] = { frame: { x: p.x, y: p.y, w, h }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w, h }, sourceSize: { w, h } };
    }
    return { png, json };
  }
  throw new Error('the atlas does not fit in ' + maxSize + 'x' + maxSize);
}
