/**
 * Art pipeline commands. Run from the repo root: npm run art -w tools/art -- <command> [args]
 *   seed   frames missing from art/frames: the original 0x72 art scaled x4 (same look), placeholder shots
 *   pack   art/frames/*.png -> client/public/assets/art/atlas.png + atlas.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FRAME, GAME_FRAMES, ITEM_FRAME, SHOT_FRAME } from '../../../client/src/frames.ts';
import { shotFrame, type ShotLook } from '../../../client/src/shots.ts';
import { blank, readPng, writePng, type Rgba } from './png.ts';
import { packAtlas } from './pack.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const FRAMES_DIR = path.join(ROOT, 'art/frames');
export const SOURCE = path.join(ROOT, 'art/source/0x72');
const ATLAS_DIR = path.join(ROOT, 'client/public/assets/art');

/** The 0x72 frames the old game used for items (only to seed placeholder icons). */
const OLD_ITEM_FRAME: Record<string, string> = {
  cafe: 'flask_yellow', bota: 'flask_blue', luneta: 'weapon_bow', pimenta: 'flask_red', coracao: 'flask_big_red',
  estilingue: 'weapon_throwing_axe', trevo: 'flask_green', agulha: 'weapon_knife', bigorna: 'weapon_hammer',
  lupa: 'weapon_red_magic_staff', ricochete: 'weapon_spear', teleguiado: 'weapon_green_magic_staff',
  escudo: 'flask_big_yellow', vampiro: 'weapon_red_gem_sword', martelo: 'weapon_big_hammer', arco: 'weapon_arrow',
  pocaoAzul: 'flask_big_blue', pocaoVerde: 'flask_big_green',
};

interface Original { atlas: Rgba; frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }> }

export function loadOriginal(): Original {
  const json = JSON.parse(fs.readFileSync(path.join(SOURCE, 'dungeon.json'), 'utf8'));
  const frames = Array.isArray(json.frames) ? Object.fromEntries(json.frames.map((f: { filename: string }) => [f.filename, f])) : json.frames;
  return { atlas: readPng(path.join(SOURCE, 'dungeon.png')), frames };
}

/** One original frame, cut out of the 0x72 atlas. */
export function originalFrame(o: Original, name: string): Rgba {
  const f = o.frames[name]?.frame;
  if (!f) throw new Error(`no original frame ${name}`);
  const out = blank(f.w, f.h);
  for (let y = 0; y < f.h; y++) out.data.set(o.atlas.data.subarray(((f.y + y) * o.atlas.width + f.x) * 4, ((f.y + y) * o.atlas.width + f.x + f.w) * 4), y * f.w * 4);
  return out;
}

/** Nearest-neighbour upscale by an integer factor. */
export function upscale(img: Rgba, k: number): Rgba {
  const out = blank(img.width * k, img.height * k);
  for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) {
    const s = (((y / k) | 0) * img.width + ((x / k) | 0)) * 4;
    out.data.set(img.data.subarray(s, s + 4), (y * out.width + x) * 4);
  }
  return out;
}

/** img upscaled by the largest integer factor that fits, centred on a size x size canvas. */
function centred(img: Rgba, size: number): Rgba {
  const k = Math.max(1, Math.floor(size / Math.max(img.width, img.height)));
  const up = upscale(img, k);
  const out = blank(size, size);
  const ox = (size - up.width) >> 1, oy = (size - up.height) >> 1;
  for (let y = 0; y < up.height; y++) for (let x = 0; x < up.width; x++) {
    const s = (y * up.width + x) * 4;
    if (up.data[s + 3]) out.data.set(up.data.subarray(s, s + 4), ((oy + y) * size + ox + x) * 4);
  }
  return out;
}

/** Today's 7x7 code-drawn orb: dark outline, coloured body, light core, white glint. Long: a 7x3 bar instead. */
function orb(body: [number, number, number], core: [number, number, number], long = false): Rgba {
  const out = blank(7, 7);
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    const d = long ? Math.max(Math.abs(x + 0.5 - 3.5) / 2.33, Math.abs(y + 0.5 - 3.5)) * 2.33 : Math.hypot(x + 0.5 - 3.5, y + 0.5 - 3.5);
    const c = d <= 1.5 ? core : d <= 2.5 ? body : d <= 3.5 ? [0x3b, 0x1f, 0x2b] : null;
    if (c) out.data.set([...c, 255], (y * 7 + x) * 4);
  }
  out.data.set([255, 255, 255, 255], (2 * 7 + 2) * 4);
  return out;
}

/** Placeholder looks until the item shots are drawn: colour, and long for the ones that rotate. */
const PLACEHOLDER_SHOTS: Partial<Record<ShotLook, [[number, number, number], [number, number, number], boolean?]>> = {
  sauce: [[0xd0, 0x30, 0x20], [0xff, 0x80, 0x60]], pebble: [[0x80, 0x80, 0x80], [0xc0, 0xc0, 0xc0]],
  grape: [[0x6a, 0x7a, 0x30], [0xa0, 0xb0, 0x60]], tooth: [[0xe8, 0xe0, 0xd0], [0xff, 0xff, 0xff], true],
  brick: [[0xa0, 0x50, 0x30], [0xd0, 0x80, 0x50]], marble: [[0x30, 0x70, 0xd0], [0x90, 0xc0, 0xff]],
  gum: [[0xf0, 0x70, 0xb0], [0xff, 0xb0, 0xd8]], eye: [[0xf0, 0xf0, 0xf0], [0x40, 0x80, 0x40]],
  skewer: [[0x90, 0x60, 0x30], [0xc0, 0x90, 0x60], true],
};

function seed() {
  fs.mkdirSync(FRAMES_DIR, { recursive: true });
  const o = loadOriginal();
  // Never overwrites: a frame already in art/frames (generated art) stays.
  const put = (name: string, img: Rgba) => {
    const file = path.join(FRAMES_DIR, `${name}.png`);
    if (!fs.existsSync(file)) writePng(file, img);
  };
  for (const name of GAME_FRAMES) put(name, upscale(originalFrame(o, name), 4));
  put(FRAME.doorClosed, centred(originalFrame(o, FRAME.doorClosed), 64));
  for (const [id, frame] of Object.entries(ITEM_FRAME)) put(frame, centred(originalFrame(o, OLD_ITEM_FRAME[id]), 64));
  put(SHOT_FRAME.default, upscale(orb([0xff, 0x9f, 0x43], [0xff, 0xe0, 0x8a]), 4));
  put(SHOT_FRAME.enemy, upscale(orb([0x9b, 0x59, 0xd0], [0xe0, 0xb0, 0xff]), 4));
  for (const [look, [body, core, long]] of Object.entries(PLACEHOLDER_SHOTS)) put(shotFrame(look as ShotLook), upscale(orb(body, core, long), 4));
  console.log(`seeded ${fs.readdirSync(FRAMES_DIR).length} frames`);
}

export function pack() {
  const frames = fs.readdirSync(FRAMES_DIR).filter((f) => f.endsWith('.png'))
    .map((f) => ({ name: f.slice(0, -4), img: readPng(path.join(FRAMES_DIR, f)) }));
  const { png, json } = packAtlas(frames);
  fs.mkdirSync(ATLAS_DIR, { recursive: true });
  writePng(path.join(ATLAS_DIR, 'atlas.png'), png);
  fs.writeFileSync(path.join(ATLAS_DIR, 'atlas.json'), JSON.stringify(json, null, 1) + '\n');
  console.log(`packed ${frames.length} frames into ${png.width}x${png.height}`);
}

const commands: Record<string, (...args: string[]) => void> = { seed, pack };
const [command, ...args] = process.argv.slice(2);
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (!commands[command]) {
    console.error(`commands: ${Object.keys(commands).join(', ')}`);
    process.exit(1);
  }
  commands[command](...args);
}
