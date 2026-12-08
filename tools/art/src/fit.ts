import { removeChromaBackground } from './background';
import { blank, type Rgba } from './png';
import { visibleBounds, type Box } from './slice';

/** For icons and shots: one box scaled uniformly to fit a size x size square minus `margin`, centred. */
export function fitIcon(img: Rgba, b: Box, size: number, margin: number): Rgba {
  const avail = size - 2 * margin;
  const bw = b.x1 - b.x0 + 1;
  const bh = b.y1 - b.y0 + 1;
  const scale = Math.min(avail / bw, avail / bh);
  const ow = Math.max(1, Math.round(bw * scale));
  const oh = Math.max(1, Math.round(bh * scale));
  const x0 = Math.floor((size - ow) / 2);
  const y0 = Math.floor((size - oh) / 2);
  return fitExact(img, b, { width: size, height: size, visible: { x0, y0, x1: x0 + ow - 1, y1: y0 + oh - 1 } });
}

/** The dark of the outline the redrawn sprites have all around. */
const OUTLINE = [24, 16, 22];

/** The image with a one texel outline around its visible pixels. */
function outlined(img: Rgba): Rgba {
  const out: Rgba = { width: img.width, height: img.height, data: new Uint8Array(img.data) };
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < img.width && y < img.height && img.data[(y * img.width + x) * 4 + 3] > 0;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (solid(x, y)) continue;
      if ([-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => solid(x + dx, y + dy)))) out.data.set([...OUTLINE, 255], (y * img.width + x) * 4);
    }
  }
  return out;
}

/**
 * A generated icon on a flat green background: the background and the shadow on it are cleared,
 * the object is fitted into a size x size square and gets the dark outline all the icons share.
 */
export function fitRawIcon(raw: Rgba, size: number): Rgba {
  const img = removeChromaBackground(raw);
  return outlined(fitIcon(img, visibleBounds([img]), size, size >= 64 ? 4 : 1));
}

/**
 * For tiles: cuts one box out of a generated sheet and stretches it to fill exactly the
 * original's visible box (each axis on its own), so the tile keeps its place in the frame
 * and meets its neighbours. Area averaged, hard-edged like fitFrames.
 */
export function fitExact(img: Rgba, b: Box, target: { width: number; height: number; visible: Box }): Rgba {
  const vis = target.visible;
  const ow = vis.x1 - vis.x0 + 1;
  const oh = vis.y1 - vis.y0 + 1;
  const sx = (b.x1 - b.x0 + 1) / ow;
  const sy = (b.y1 - b.y0 + 1) / oh;
  const out = blank(target.width, target.height);
  for (let oy = 0; oy < oh; oy++) {
    for (let ox = 0; ox < ow; ox++) {
      let r = 0, g = 0, bl = 0, a = 0, n = 0;
      for (let y = Math.floor(b.y0 + oy * sy); y < Math.ceil(b.y0 + (oy + 1) * sy); y++) {
        for (let x = Math.floor(b.x0 + ox * sx); x < Math.ceil(b.x0 + (ox + 1) * sx); x++) {
          const i = (y * img.width + x) * 4;
          const al = img.data[i + 3] / 255;
          r += img.data[i] * al;
          g += img.data[i + 1] * al;
          bl += img.data[i + 2] * al;
          a += al;
          n++;
        }
      }
      if (n === 0 || a / n < 0.5) continue;
      out.data.set([Math.round(r / a), Math.round(g / a), Math.round(bl / a), 255], ((vis.y0 + oy) * target.width + vis.x0 + ox) * 4);
    }
  }
  return out;
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/**
 * Cuts each box out of a generated strip and fits it into a frame of the target size, frame
 * by frame against that frame's own original (`originals[i]`, its visible box in texels):
 * - one scale for all frames: the median of original height / drawn height, so a frame the
 *   original raises (a hop, a hurt frame) neither inflates nor shrinks the others;
 * - each frame's lowest row on its own original feet row (hops are kept), centred on its own
 *   original centre;
 * - nothing is ever cut off: a drawing that would not fit is slid back inside the frame, and
 *   the scale is lowered if one is wider or taller than the frame allows;
 * - area averaged, then hard-edged (a pixel is opaque when at least half covered).
 */
export function fitFrames(img: Rgba, boxes: Box[], target: { width: number; height: number; originals: Box[] }): Rgba[] {
  const { width, height, originals } = target;
  const bw = (b: Box) => b.x1 - b.x0 + 1;
  const bh = (b: Box) => b.y1 - b.y0 + 1;
  const scale = Math.min(
    median(boxes.map((b, i) => bh(originals[i]) / bh(b))),
    ...boxes.map((b) => width / bw(b)),
    ...boxes.map((b, i) => (originals[i].y1 + 1) / bh(b)),
  );
  return boxes.map((b, i) => {
    const orig = originals[i];
    const ow = Math.min(width, Math.max(1, Math.round(bw(b) * scale)));
    const oh = Math.min(orig.y1 + 1, Math.max(1, Math.round(bh(b) * scale)));
    const sx = bw(b) / ow;
    const sy = bh(b) / oh;
    const left = Math.min(width - ow, Math.max(0, Math.round((orig.x0 + orig.x1 + 1) / 2 - ow / 2)));
    const top = orig.y1 + 1 - oh;
    const out = blank(width, height);
    for (let oy = 0; oy < oh; oy++) {
      for (let ox = 0; ox < ow; ox++) {
        const dx = left + ox;
        const dy = top + oy;
        if (dx < 0 || dy < 0 || dx >= width || dy >= height) continue;
        let r = 0, g = 0, bl = 0, a = 0, n = 0;
        for (let y = Math.floor(b.y0 + oy * sy); y < Math.ceil(b.y0 + (oy + 1) * sy); y++) {
          for (let x = Math.floor(b.x0 + ox * sx); x < Math.ceil(b.x0 + (ox + 1) * sx); x++) {
            const i = (y * img.width + x) * 4;
            const al = img.data[i + 3] / 255;
            r += img.data[i] * al;
            g += img.data[i + 1] * al;
            bl += img.data[i + 2] * al;
            a += al;
            n++;
          }
        }
        if (n === 0 || a / n < 0.5) continue;
        out.data.set([Math.round(r / a), Math.round(g / a), Math.round(bl / a), 255], (dy * width + dx) * 4);
      }
    }
    return out;
  });
}
