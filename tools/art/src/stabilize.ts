import type { Rgba } from './png';

/**
 * Removes "boiling" between redrawn frames: wherever an original frame is pixel-identical
 * (and opaque) to the original frame 0, the redrawn frame takes frame 0's redrawn block,
 * so only what moves in the original moves in the redraw. `scale` texels per original pixel.
 */
export function stabilize(newFrames: Rgba[], oldFrames: Rgba[], scale: number): Rgba[] {
  const base = newFrames[0];
  const o0 = oldFrames[0];
  return newFrames.map((f, i) => {
    if (i === 0) return f;
    const out: Rgba = { width: f.width, height: f.height, data: new Uint8Array(f.data) };
    const oi = oldFrames[i];
    for (let y = 0; y < o0.height; y++) {
      for (let x = 0; x < o0.width; x++) {
        const k = (y * o0.width + x) * 4;
        const same = o0.data[k + 3] === 255 && oi.data[k + 3] === 255
          && o0.data[k] === oi.data[k] && o0.data[k + 1] === oi.data[k + 1] && o0.data[k + 2] === oi.data[k + 2];
        if (!same) continue;
        for (let by = 0; by < scale; by++) {
          const from = ((y * scale + by) * f.width + x * scale) * 4;
          out.data.set(base.data.subarray(from, from + scale * 4), from);
        }
      }
    }
    return out;
  });
}
