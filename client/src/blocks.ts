import { spikeStage, type Block, type BlockKind } from '@simplegame/shared';
import { BLOCK_FRAME, BUTTON_DOWN, CHEST_OPEN, SPIKE_FRAMES } from './frames';

/**
 * How a floor obstacle is drawn. Flat ones (pit, spikes, debris, button) lie on the floor
 * under everything; standing ones (rock, crate, dart trap, chest) sort with bodies by their
 * bottom edge.
 */
export function blockView(kind: BlockKind): { frame: string; flat: boolean } {
  return { frame: BLOCK_FRAME[kind], flat: kind === 'pit' || kind === 'spikes' || kind === 'debris' || kind === 'button' };
}

/**
 * A block's frame on this tick: spikes rise and fall with the beat, and once a challenge
 * room's traps are off its button shows pressed and its chest open.
 */
export function blockFrame(b: Block, tick: number, trapsOff: boolean): string {
  if (b.kind === 'spikes') return SPIKE_FRAMES[spikeStage(tick, b.phase, trapsOff)];
  if (b.kind === 'button' && trapsOff) return BUTTON_DOWN;
  if (b.kind === 'chest' && trapsOff) return CHEST_OPEN[2];
  return BLOCK_FRAME[b.kind];
}
