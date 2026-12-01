import type { BlockKind } from '@simplegame/shared';
import { BLOCK_FRAME } from './frames';

/**
 * How a floor obstacle is drawn. Flat ones (pit, spikes, debris) lie on the floor under
 * everything; standing ones (rock, crate) sort with bodies by their bottom edge.
 */
export function blockView(kind: BlockKind): { frame: string; flat: boolean } {
  return { frame: BLOCK_FRAME[kind], flat: kind === 'pit' || kind === 'spikes' || kind === 'debris' };
}
