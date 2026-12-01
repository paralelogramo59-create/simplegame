import { describe, it, expect } from 'vitest';
import { blockView } from '../src/blocks';
import { BLOCK_FRAME } from '../src/frames';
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
});
