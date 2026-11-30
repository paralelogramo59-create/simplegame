import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { GAME_FRAMES } from '../../../client/src/frames.ts';
import { FRAMES_DIR, loadOriginal, originalFrame } from '../src/cli.ts';
import { readPng } from '../src/png.ts';
import { visibleBounds } from '../src/slice.ts';

/** Texels per world pixel. */
const K = 4;

describe('the redrawn sprites, frame by frame (what is drawn, not just the frame size)', () => {
  const o = loadOriginal();
  const frames = GAME_FRAMES.filter((n) => fs.existsSync(path.join(FRAMES_DIR, `${n}.png`)));

  it('stand where the originals stand and are no taller (players dodge by the sprite)', () => {
    expect(frames.length).toBe(GAME_FRAMES.length);
    const problems: string[] = [];
    for (const name of frames) {
      const old = visibleBounds([originalFrame(o, name)]);
      const now = visibleBounds([readPng(path.join(FRAMES_DIR, `${name}.png`))]);
      const oldBottom = old.y1 * K + K - 1;
      const oldHeight = (old.y1 - old.y0 + 1) * K;
      const height = now.y1 - now.y0 + 1;
      if (Math.abs(now.y1 - oldBottom) > K) problems.push(`${name}: feet at texel row ${now.y1}, original ${oldBottom}`);
      if (height > oldHeight + K) problems.push(`${name}: ${height} texels tall, original ${oldHeight}`);
      if (height < oldHeight * 0.75) problems.push(`${name}: ${height} texels tall, original ${oldHeight} (shrunk)`);
    }
    expect(problems).toEqual([]);
  });
});
