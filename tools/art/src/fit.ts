import { blank, type Rgba } from './png';
import type { Box } from './slice';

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

/**
 * Cuts each box out of a generated strip and fits it into a frame of the target size: one
 * common scale for all frames (the tallest box gets the original's visible height), the
 * lowest row on the original feet row, centred on the original's visible centre, area
 * averaged and then hard-edged (a pixel is opaque when at least half covered).
 */
export function fitFrames(img: Rgba, boxes: Box[], target: { width: number; height: number; visible: Box }): Rgba[] {
  const vis = target.visible;
  const visH = vis.y1 - vis.y0 + 1;
  const scale = visH / Math.max(...boxes.map((b) => b.y1 - b.y0 + 1));
  const centreX = (vis.x0 + vis.x1 + 1) / 2;
  return boxes.map((b) => {
    const bw = b.x1 - b.x0 + 1;
    const bh = b.y1 - b.y0 + 1;
    const ow = Math.max(1, Math.round(bw * scale));
    const oh = Math.max(1, Math.round(bh * scale));
    const sx = bw / ow;
    const sy = bh / oh;
    const left = Math.round(centreX - ow / 2);
    const top = vis.y1 + 1 - oh;
    const out = blank(target.width, target.height);
    for (let oy = 0; oy < oh; oy++) {
      for (let ox = 0; ox < ow; ox++) {
        const dx = left + ox;
        const dy = top + oy;
        if (dx < 0 || dy < 0 || dx >= target.width || dy >= target.height) continue;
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
        out.data.set([Math.round(r / a), Math.round(g / a), Math.round(bl / a), 255], (dy * target.width + dx) * 4);
      }
    }
    return out;
  });
}
