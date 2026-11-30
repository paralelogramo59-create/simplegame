import type { Rgba } from './png';

/** Colour distance (sum of channel differences) still counted as the background. */
const TOLERANCE = 60;

/**
 * Sometimes the generator paints a flat background despite being asked for transparency.
 * When the image's border is opaque, everything connected to the border that is close to the
 * border's typical colour becomes transparent (a flood fill, so light pixels inside the
 * sprite stay). An image whose border is already mostly transparent is returned as is.
 */
export function removeBackground(img: Rgba): Rgba {
  const { width: w, height: h, data } = img;
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) border.push(y * w, y * w + w - 1);
  const opaque = border.filter((p) => data[p * 4 + 3] > 200);
  if (opaque.length < border.length / 2) return img;
  const channel = (c: number) => {
    const v = opaque.map((p) => data[p * 4 + c]).sort((a, b) => a - b);
    return v[v.length >> 1];
  };
  const bg = [channel(0), channel(1), channel(2)];
  const isBg = (p: number) => data[p * 4 + 3] > 0
    && Math.abs(data[p * 4] - bg[0]) + Math.abs(data[p * 4 + 1] - bg[1]) + Math.abs(data[p * 4 + 2] - bg[2]) <= TOLERANCE;
  const out: Rgba = { width: w, height: h, data: new Uint8Array(data) };
  const seen = new Uint8Array(w * h);
  const stack = border.filter(isBg);
  for (const p of stack) seen[p] = 1;
  while (stack.length) {
    const p = stack.pop()!;
    out.data[p * 4 + 3] = 0;
    const x = p % w, y = (p / w) | 0;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
      if (q >= 0 && !seen[q] && isBg(q)) {
        seen[q] = 1;
        stack.push(q);
      }
    }
  }
  return out;
}
