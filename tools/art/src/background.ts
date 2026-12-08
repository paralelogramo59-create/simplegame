import type { Rgba } from './png';

/** Colour distance (sum of channel differences) still counted as the background. */
const TOLERANCE = 60;

/** How far (degrees, toward cyan) a ground shadow's hue may sit from the green screen's. */
const SHADOW_DRIFT = 75;

/** Every pixel on the image's border, as pixel indexes. */
function borderOf(w: number, h: number): number[] {
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) border.push(y * w, y * w + w - 1);
  return border;
}

/** The typical (median) colour of the border pixels that are opaque, or null when the border is already mostly transparent. */
function borderColour(img: Rgba, border: number[]): number[] | null {
  const opaque = border.filter((p) => img.data[p * 4 + 3] > 200);
  if (opaque.length < border.length / 2) return null;
  const channel = (c: number) => {
    const v = opaque.map((p) => img.data[p * 4 + c]).sort((a, b) => a - b);
    return v[v.length >> 1];
  };
  return [channel(0), channel(1), channel(2)];
}

/** Everything connected to the border through pixels `isBg` accepts becomes transparent (a flood fill, so light pixels inside the sprite stay). */
function floodFromBorder(img: Rgba, border: number[], isBg: (p: number) => boolean): Rgba {
  const { width: w, height: h } = img;
  const out: Rgba = { width: w, height: h, data: new Uint8Array(img.data) };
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

/**
 * Sometimes the generator paints a flat background despite being asked for transparency.
 * When the image's border is opaque, everything connected to the border that is close to the
 * border's typical colour becomes transparent (a flood fill, so light pixels inside the
 * sprite stay). An image whose border is already mostly transparent is returned as is.
 */
export function removeBackground(img: Rgba): Rgba {
  const border = borderOf(img.width, img.height);
  const bg = borderColour(img, border);
  if (!bg) return img;
  const { data } = img;
  return floodFromBorder(img, border, (p) => data[p * 4 + 3] > 0
    && Math.abs(data[p * 4] - bg[0]) + Math.abs(data[p * 4 + 1] - bg[1]) + Math.abs(data[p * 4 + 2] - bg[2]) <= TOLERANCE);
}

/** Hue in degrees, saturation and value (both 0 to 1). */
function hsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let hue = 0;
  if (d > 0) hue = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue * 60, max === 0 ? 0 : d / max, max / 255];
}

/**
 * For a picture on a flat, saturated background (a green screen). Besides the flat colour, the
 * darker shadow the model paints on the ground under an object counts as background: a lower
 * brightness, and a hue that may drift toward cyan (the shadows came out 35 to 50 degrees
 * bluer than the screen). Both are cleared when connected to the border, so an object's own
 * outline keeps its inside; a shadow is bright enough that the outline, which is nearly
 * black, never passes for one. A border that is hardly saturated falls back to `removeBackground`.
 */
export function removeChromaBackground(img: Rgba): Rgba {
  const border = borderOf(img.width, img.height);
  const bg = borderColour(img, border);
  if (!bg) return img;
  const [bgHue, bgSat, bgVal] = hsv(bg[0], bg[1], bg[2]);
  if (bgSat < 0.2) return removeBackground(img);
  const { data } = img;
  return floodFromBorder(img, border, (p) => {
    if (data[p * 4 + 3] === 0) return false;
    const [r, g, b] = [data[p * 4], data[p * 4 + 1], data[p * 4 + 2]];
    if (Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]) <= TOLERANCE) return true;
    const [hue, sat, val] = hsv(r, g, b);
    const drift = ((hue - bgHue + 540) % 360) - 180;
    if (Math.abs(drift) <= 30 && sat >= 0.4 * bgSat && val >= 0.25 * bgVal && val <= 1.1 * bgVal) return true;
    return drift > 0 && drift <= SHADOW_DRIFT && sat >= 0.4 * bgSat && val >= 0.3 * bgVal && val <= 0.8 * bgVal;
  });
}
