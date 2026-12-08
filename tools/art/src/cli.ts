/**
 * Art pipeline commands. Run from the repo root: npm run art -w tools/art -- <command> [args]
 *   seed   frames missing from art/frames: the original 0x72 art scaled x4 (same look), placeholder shots
 *   fallbacks   which item icons are still the code-drawn stand-ins (exit 1 if any: none may reach main)
 *   pack   art/frames/*.png -> client/public/assets/art/atlas.png + atlas.json
 *   ref <id>             reference strip: the asset's original frames x16 on grey -> art/raw/<id>-ref.png
 *   gen <id>...          Codex redraws each asset from its reference + the approved style -> art/raw/<id>.png
 *   process <id> [--stabilize]   slice, fit and (optionally) stabilise art/raw/<id>.png -> art/frames
 *   draw <id>...         icons only, without Codex: the AI Horde (free, no account) draws each icon from its description, two candidates every -> art/raw/icons/<frame>.<n>.png
 *   fit <id>...          icons only: clears the background of the candidate copied to art/raw/icons/<frame>.png and fits it into the square -> art/frames
 *   gif <id>             before/after animation -> art/raw/<id>.gif
 *   sheet                every frame in art/frames -> art/raw/contact-sheet.png
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FRAME, GAME_FRAMES, ITEM_FRAME, SHOT_FRAME } from '../../../client/src/frames.ts';
import { shotFrame, type ShotLook } from '../../../client/src/shots.ts';
import { blank, readPng, writePng, type Rgba } from './png.ts';
import { packAtlas } from './pack.ts';
import { sliceStrip, splitEven, visibleBounds, type Box } from './slice.ts';
import { fitExact, fitFrames, fitIcon, fitRawIcon } from './fit.ts';
import { stabilize } from './stabilize.ts';
import { removeBackground } from './background.ts';
import { assetById, iconPrompt, stripPrompt, tilePrompt } from './assets.ts';
import { generateImage } from './generate.ts';
import { drawIcons } from './horde.ts';
import { blit, contactSheet, writeGif } from './sheet.ts';
import { fallbackIcon } from './fallbackIcons.ts';
import type { ItemId } from '../../../shared/src/index.ts';
import { createHash } from 'node:crypto';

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
  for (const [id, frame] of Object.entries(ITEM_FRAME)) if (OLD_ITEM_FRAME[id]) put(frame, centred(originalFrame(o, OLD_ITEM_FRAME[id]), 64));
  // Items still without any icon get a code-drawn stand-in; the manifest remembers it so `fallbacks` can tell later.
  const manifest = readFallbacks();
  for (const [id, frame] of Object.entries(ITEM_FRAME)) {
    const file = path.join(FRAMES_DIR, `${frame}.png`);
    if (fs.existsSync(file)) continue;
    const icon = fallbackIcon(id as ItemId);
    writePng(file, icon);
    manifest[id] = hashOf(file);
  }
  fs.writeFileSync(FALLBACKS, JSON.stringify(manifest, null, 1) + '\n');
  put(SHOT_FRAME.default, upscale(orb([0xff, 0x9f, 0x43], [0xff, 0xe0, 0x8a]), 4));
  put(SHOT_FRAME.enemy, upscale(orb([0x9b, 0x59, 0xd0], [0xe0, 0xb0, 0xff]), 4));
  for (const [look, [body, core, long]] of Object.entries(PLACEHOLDER_SHOTS)) put(shotFrame(look as ShotLook), upscale(orb(body, core, long), 4));
  console.log(`seeded ${fs.readdirSync(FRAMES_DIR).length} frames`);
}

const FALLBACKS = path.join(ROOT, 'art/fallback-items.json');
const hashOf = (file: string): string => createHash('sha1').update(fs.readFileSync(file)).digest('hex');
const readFallbacks = (): Record<string, string> => (fs.existsSync(FALLBACKS) ? JSON.parse(fs.readFileSync(FALLBACKS, 'utf8')) : {});

/** Items whose icon is still the code-drawn stand-in (the file is byte for byte what was drawn). Real art replaces the file and ends the listing. */
export function stillFallback(): string[] {
  return Object.entries(readFallbacks())
    .filter(([id, hash]) => {
      const file = path.join(FRAMES_DIR, `${ITEM_FRAME[id as ItemId]}.png`);
      return fs.existsSync(file) && hashOf(file) === hash;
    })
    .map(([id]) => id);
}

function fallbacks() {
  const left = stillFallback();
  console.log(left.length === 0 ? 'no stand-in item icons left' : `${left.length} item icons are still code-drawn stand-ins:
${left.join(' ')}`);
  if (left.length > 0) process.exitCode = 1;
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

const RAW = path.join(ROOT, 'art/raw');
const ICONS = path.join(RAW, 'icons');
/** Drawings the Horde makes of every icon; the best one is copied to art/raw/icons/<frame>.png. */
const CANDIDATES = 2;
const STYLE = path.join(ROOT, 'art/reference/approved-orc-run.png');
const REF_SCALE = 16;
const REF_GAP = 32;
const GREY: [number, number, number] = [0x8a, 0x8a, 0x8a];

/** The asset's original frames x16, side by side on flat grey, bottoms aligned. */
function ref(id: string) {
  const a = assetById(id);
  const o = loadOriginal();
  const frames = (a.source ?? a.frames).map((n) => upscale(originalFrame(o, n), REF_SCALE));
  const fw = Math.max(...frames.map((f) => f.width)), fh = Math.max(...frames.map((f) => f.height));
  const out = blank(frames.length * fw + (frames.length + 1) * REF_GAP, fh + 2 * REF_GAP);
  for (let i = 0; i < out.width * out.height; i++) out.data.set([...GREY, 255], i * 4);
  frames.forEach((f, i) => blit(out, f, REF_GAP + i * (fw + REF_GAP), REF_GAP + fh - f.height));
  fs.mkdirSync(RAW, { recursive: true });
  writePng(path.join(RAW, `${id}-ref.png`), out);
  console.log(`${id}-ref.png ${out.width}x${out.height}`);
}

function gen(...ids: string[]) {
  for (const id of ids) {
    const a = assetById(id);
    if (a.kind === 'icons') {
      generateImage(iconPrompt(a), [STYLE], path.join(RAW, `${id}.png`));
      console.log(`generated ${id}`);
      continue;
    }
    const refFile = path.join(RAW, `${id}-ref.png`);
    if (!fs.existsSync(refFile)) ref(id);
    generateImage(a.kind === 'tiles' ? tilePrompt(a) : stripPrompt(a), [refFile, STYLE], path.join(RAW, `${id}.png`));
    console.log(`generated ${id}`);
  }
}

async function draw(...ids: string[]) {
  const assets = ids.map(assetById);
  if (assets.some((a) => a.kind !== 'icons')) throw new Error('draw is for icons only');
  // All the batches go to the service together, so its volunteers work on them side by side.
  await drawIcons(assets.flatMap((a) => a.frames.flatMap((frame, i) => Array.from({ length: CANDIDATES }, (_, k) => ({
    name: `${frame}.${k + 1}`, description: a.icons?.[i] ?? '', seed: 1000 * (k + 1) + i,
  })))), ICONS);
}

/** Only an icon somebody looked at and copied to art/raw/icons/<frame>.png goes into the game. */
function fit(...ids: string[]) {
  for (const id of ids) {
    const a = assetById(id);
    const size = a.size ?? 64;
    for (const frame of a.frames) {
      const picked = path.join(ICONS, `${frame}.png`);
      if (!fs.existsSync(picked)) throw new Error(`${id}: no pick for ${frame}: copy the best of its candidates to ${picked}`);
      writePng(path.join(FRAMES_DIR, `${frame}.png`), fitRawIcon(readPng(picked), size));
    }
    console.log(`${id}: ${a.frames.length} icons of ${size}x${size}`);
  }
}

const times = (b: Box, k: number): Box => ({ x0: b.x0 * k, y0: b.y0 * k, x1: b.x1 * k + k - 1, y1: b.y1 * k + k - 1 });

function process_(id: string, flag?: string) {
  const a = assetById(id);
  if (a.kind === 'icons') {
    const sheet = removeBackground(readPng(path.join(RAW, `${id}.png`)));
    let boxes = sliceStrip(sheet);
    if (boxes.length === 1 && a.frames.length > 1) boxes = splitEven(boxes[0], a.frames.length);
    // An icon drawn in pieces (a speaker and its waves) comes back as several boxes: the
    // closest neighbours are joined until there are as many as icons.
    while (boxes.length > a.frames.length) {
      let at = 0, gap = Infinity;
      for (let i = 0; i + 1 < boxes.length; i++) {
        const g = boxes[i + 1].x0 - boxes[i].x1;
        if (g < gap) { gap = g; at = i; }
      }
      const [l, r] = [boxes[at], boxes[at + 1]];
      console.log(`${id}: joined two pieces ${gap}px apart (${boxes.length - 1} left)`);
      boxes.splice(at, 2, { x0: l.x0, y0: Math.min(l.y0, r.y0), x1: r.x1, y1: Math.max(l.y1, r.y1) });
    }
    if (boxes.length !== a.frames.length) throw new Error(`${id}: found ${boxes.length} icons, expected ${a.frames.length}`);
    const size = a.size ?? 64;
    a.frames.forEach((n, i) => writePng(path.join(FRAMES_DIR, `${n}.png`), fitIcon(sheet, boxes[i], size, size >= 64 ? 4 : 1)));
    console.log(`${id}: ${a.frames.length} icons of ${size}x${size}`);
    return;
  }
  const o = loadOriginal();
  const olds = (a.like ?? a.source ?? a.frames).map((n) => originalFrame(o, n));
  // A flat background painted despite the prompt is removed first.
  const strip = removeBackground(readPng(path.join(RAW, `${id}.png`)));
  let boxes = sliceStrip(strip);
  // Tiles drawn edge to edge come back as one block: cut it evenly.
  if (a.kind === 'tiles' && boxes.length === 1 && a.frames.length > 1) boxes = splitEven(boxes[0], a.frames.length);
  if (boxes.length !== a.frames.length) throw new Error(`${id}: found ${boxes.length} frames in the strip, expected ${a.frames.length}`);
  const k = a.scale ?? 4;
  if (a.kind === 'tiles') {
    // Each tile on its own: stretched to exactly where its original sits in the frame.
    const tiles = boxes.map((b, i) => fitExact(strip, b, { width: olds[i].width * k, height: olds[i].height * k, visible: times(visibleBounds([olds[i]]), k) }));
    a.frames.forEach((n, i) => writePng(path.join(FRAMES_DIR, `${n}.png`), tiles[i]));
    console.log(`${id}: ${tiles.length} tiles`);
    return;
  }
  // Each frame against its own original: same height, same feet row (hops kept).
  const target = { width: olds[0].width * k, height: olds[0].height * k, originals: olds.map((f) => times(visibleBounds([f]), k)) };
  let frames = fitFrames(strip, boxes, target);
  if (flag === '--stabilize') frames = stabilize(frames, olds, 4);
  a.frames.forEach((n, i) => writePng(path.join(FRAMES_DIR, `${n}.png`), frames[i]));
  console.log(`${id}: ${frames.length} frames of ${target.width}x${target.height}${flag === '--stabilize' ? ', stabilised' : ''}`);
}

function gif(id: string) {
  const a = assetById(id);
  const o = loadOriginal();
  const before = (a.source ?? a.frames).map((n) => upscale(originalFrame(o, n), 4));
  const after = a.frames.map((n) => readPng(path.join(FRAMES_DIR, `${n}.png`)));
  writeGif(path.join(RAW, `${id}.gif`), [before, after], 125, 2);
  console.log(`${id}.gif`);
}

function sheet() {
  const names = fs.readdirSync(FRAMES_DIR).filter((f) => f.endsWith('.png')).sort();
  fs.mkdirSync(RAW, { recursive: true });
  writePng(path.join(RAW, 'contact-sheet.png'), contactSheet(names.map((f) => readPng(path.join(FRAMES_DIR, f)))));
  console.log(`contact-sheet.png: ${names.length} frames`);
}

/** For each asset, its original frames (x4) above the redrawn ones -> art/raw/compare.png. */
function compare(...ids: string[]) {
  const o = loadOriginal();
  const rows: Rgba[][] = [];
  for (const id of ids) {
    const a = assetById(id);
    rows.push((a.source ?? a.frames).map((n) => upscale(originalFrame(o, n), 4)));
    rows.push(a.frames.map((n) => readPng(path.join(FRAMES_DIR, `${n}.png`))));
  }
  const cell = Math.max(...rows.flat().map((f) => Math.max(f.width, f.height))) + 8;
  const out = blank(8 + Math.max(...rows.map((r) => r.length)) * cell, 8 + rows.length * cell);
  for (let i = 0; i < out.width * out.height; i++) out.data.set([0x3a, 0x2c, 0x34, 255], i * 4);
  rows.forEach((r, j) => r.forEach((f, i) => blit(out, f, 8 + i * cell + ((cell - 8 - f.width) >> 1), 8 + j * cell + (cell - 8 - f.height))));
  writePng(path.join(RAW, 'compare.png'), out);
  console.log(`compare.png ${out.width}x${out.height}`);
}

const commands: Record<string, (...args: string[]) => void | Promise<void>> = { seed, fallbacks, pack, ref, gen, process: process_, draw, fit, gif, sheet, compare };
const [command, ...args] = process.argv.slice(2);
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (!commands[command]) {
    console.error(`commands: ${Object.keys(commands).join(', ')}`);
    process.exit(1);
  }
  await commands[command](...args);
}
