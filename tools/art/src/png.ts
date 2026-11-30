import fs from 'node:fs';
import { PNG } from 'pngjs';

/** An 8-bit RGBA image. */
export interface Rgba {
  width: number;
  height: number;
  data: Uint8Array;
}

export function readPng(path: string): Rgba {
  const p = PNG.sync.read(fs.readFileSync(path));
  return { width: p.width, height: p.height, data: new Uint8Array(p.data) };
}

export function writePng(path: string, img: Rgba): void {
  const p = new PNG({ width: img.width, height: img.height });
  p.data = Buffer.from(img.data);
  fs.writeFileSync(path, PNG.sync.write(p));
}

export function blank(width: number, height: number): Rgba {
  return { width, height, data: new Uint8Array(width * height * 4) };
}
