import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { ITEMS } from '@simplegame/shared';
import { THEMED_FRAMES } from '../src/phase';
import { BLOCK_FRAME, BUTTON_DOWN, CHEST_OPEN, ENEMY_ANIMS, FRAME, GAME_FRAMES, ITEM_FRAME, MONSTER_SIZE, SHOT_FRAME, SPIKE_FRAMES } from '../src/frames';
import { SHOT_LOOKS, shotFrame } from '../src/shots';

interface Atlas { frames: Record<string, { frame: { w: number; h: number } }>; meta: { size: { w: number; h: number } } }
const read = (rel: string): Atlas => JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), 'utf8'));
const original = read('../../art/source/0x72/dungeon.json');
const atlas = read('../public/assets/art/atlas.json');
const size = (a: Atlas, name: string) => a.frames[name]?.frame;

describe('the game atlas', () => {
  it('has every sprite at exactly 4 times its original size, so world sizes and hitboxes do not change', () => {
    expect(GAME_FRAMES.length).toBeGreaterThan(60);
    for (const name of GAME_FRAMES) {
      const old = size(original, name);
      expect(old, name).toBeDefined();
      expect(size(atlas, name), name).toMatchObject({ w: old.w * 4, h: old.h * 4 });
    }
  });
  it('has the door at one tile (it is drawn stretched to a tile)', () => {
    expect(size(atlas, FRAME.doorClosed)).toMatchObject({ w: 64, h: 64 });
  });
  it('has an icon for every item', () => {
    for (const id of Object.keys(ITEMS) as (keyof typeof ITEMS)[]) expect(size(atlas, ITEM_FRAME[id]), id).toMatchObject({ w: 64, h: 64 });
  });
  it('has the default and enemy shots', () => {
    expect(size(atlas, SHOT_FRAME.default)).toMatchObject({ w: 28, h: 28 });
    expect(size(atlas, SHOT_FRAME.enemy)).toMatchObject({ w: 28, h: 28 });
  });
  it('has a frame for every shot look', () => {
    expect(SHOT_LOOKS).toHaveLength(15);
    for (const look of SHOT_LOOKS) expect(size(atlas, shotFrame(look)), look).toMatchObject({ w: 28, h: 28 });
  });
  it('has the obstacle frames', () => {
    expect(size(atlas, BLOCK_FRAME.rock)).toMatchObject({ w: 64, h: 64 });
    expect(size(atlas, BLOCK_FRAME.debris)).toMatchObject({ w: 64, h: 64 });
    for (const name of [BLOCK_FRAME.crate, BLOCK_FRAME.pit, ...SPIKE_FRAMES]) expect(GAME_FRAMES, name).toContain(name);
    expect(SPIKE_FRAMES).toContain(BLOCK_FRAME.spikes);
  });
  it('has the challenge room frames', () => {
    expect(size(atlas, BLOCK_FRAME.turret)).toMatchObject({ w: 64, h: 64 });
    expect(size(atlas, shotFrame('dart'))).toMatchObject({ w: 28, h: 28 });
    for (const name of [BLOCK_FRAME.button, BUTTON_DOWN, ...CHEST_OPEN]) expect(GAME_FRAMES, name).toContain(name);
    expect(CHEST_OPEN[0]).toBe(BLOCK_FRAME.chest);
  });
  it('has every new monster at 4 times the size of the sprite it replaces the look of', () => {
    for (const [kind, [w, h]] of Object.entries(MONSTER_SIZE)) {
      expect(ENEMY_ANIMS[kind as keyof typeof ENEMY_ANIMS][0], kind).toBe(`m_${kind}_f`);
      for (let i = 0; i < 4; i++) expect(size(atlas, `m_${kind}_f${i}`), `${kind} frame ${i}`).toMatchObject({ w: w * 4, h: h * 4 });
    }
    expect(Object.keys(MONSTER_SIZE)).toHaveLength(20);
  });
  it('has the room tiles and the pit of the Esgoto and the Fornalha at 4 times their original size', () => {
    expect(THEMED_FRAMES).toHaveLength(15);
    for (const phase of [2, 3, 4]) {
      for (const name of THEMED_FRAMES) {
        const old = size(original, name);
        expect(size(atlas, `p${phase}_${name}`), `p${phase}_${name}`).toMatchObject({ w: old.w * 4, h: old.h * 4 });
      }
    }
  });
  it('has the title screen pieces: doors, banner, button frame and six icons', () => {
    const door = size(atlas, 'menu_door'), banner = size(atlas, 'menu_banner'), panel = size(atlas, 'menu_panel');
    expect(door.h).toBeGreaterThan(150);
    expect(door.w).toBeLessThanOrEqual(256);
    expect(banner.w).toBeLessThanOrEqual(256);
    expect(panel.w).toBeGreaterThanOrEqual(40);
    for (const name of ['menu_swords', 'menu_skull', 'menu_sound', 'menu_music', 'menu_full', 'menu_torch']) {
      expect(size(atlas, name), name).toMatchObject({ w: 64, h: 64 });
    }
  });
  it('fits in 2048 x 2048, so low-end phones can load it', () => {
    expect(atlas.meta.size.w).toBeLessThanOrEqual(2048);
    expect(atlas.meta.size.h).toBeLessThanOrEqual(2048);
  });
});
