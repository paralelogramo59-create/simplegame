import { describe, it, expect } from 'vitest';
import { blockFrame, blockView } from '../src/blocks';
import { BLOCK_FRAME, BUTTON_DOWN, CHEST_OPEN, SPIKE_FRAMES } from '../src/frames';
import { SOUNDS } from '../src/sfx';

describe('blockView', () => {
  it('draws pits, spikes and debris flat on the floor, rocks and crates standing', () => {
    expect(blockView('pit')).toEqual({ frame: BLOCK_FRAME.pit, flat: true });
    expect(blockView('spikes')).toEqual({ frame: BLOCK_FRAME.spikes, flat: true });
    expect(blockView('debris')).toEqual({ frame: BLOCK_FRAME.debris, flat: true });
    expect(blockView('rock')).toEqual({ frame: BLOCK_FRAME.rock, flat: false });
    expect(blockView('crate')).toEqual({ frame: BLOCK_FRAME.crate, flat: false });
  });
  it('a crate breaking has its own sound', () => {
    expect(SOUNDS.crack.length).toBeGreaterThan(0);
  });
  it('blockFrame animates rhythmic spikes with the room tick', () => {
    const b = { col: 3, row: 3, kind: 'spikes' as const, phase: 0 as const };
    expect(blockFrame(b, 0, false)).toBe(SPIKE_FRAMES[0]);
    expect(blockFrame(b, 22, false)).toBe(SPIKE_FRAMES[1]);
    expect(blockFrame(b, 27, false)).toBe(SPIKE_FRAMES[2]);
    expect(blockFrame(b, 40, false)).toBe(SPIKE_FRAMES[3]);
    expect(blockFrame(b, 40, true)).toBe(SPIKE_FRAMES[0]);
    expect(blockFrame({ col: 3, row: 3, kind: 'spikes' }, 5, false)).toBe(SPIKE_FRAMES[3]);
  });
  it('the button shows pressed and the chest open once the traps are off', () => {
    expect(blockFrame({ col: 1, row: 1, kind: 'button' }, 0, false)).toBe(BLOCK_FRAME.button);
    expect(blockFrame({ col: 1, row: 1, kind: 'button' }, 0, true)).toBe(BUTTON_DOWN);
    expect(blockFrame({ col: 1, row: 1, kind: 'chest' }, 0, false)).toBe(CHEST_OPEN[0]);
    expect(blockFrame({ col: 1, row: 1, kind: 'chest' }, 0, true)).toBe(CHEST_OPEN[2]);
    expect(blockView('button').flat).toBe(true);
    expect(blockView('turret').flat).toBe(false);
    expect(blockView('chest').flat).toBe(false);
  });
});
