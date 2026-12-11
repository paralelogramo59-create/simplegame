import { spikeStage, type Block, type BlockKind, type Phase } from '@simplegame/shared';
import { themed } from './phase';
import { BLOCK_FRAME, BUTTON_DOWN, CHEST_OPEN, SPIKE_FRAMES, isCustomTile } from './frames';

const FLAT: ReadonlySet<BlockKind> = new Set([
  'pit', 'spikes', 'debris', 'button', 'water', 'oil', 'web', 'vent', 'rune',
]);

/**
 * How a floor obstacle is drawn. Flat ones (pit, spikes, debris, button, water, oil, web, vent,
 * rune) lie on the floor under everything; standing ones (rock, crate, dart trap, chest, barrel,
 * totem) sort with bodies by their bottom edge.
 */
export function blockView(kind: BlockKind, phase: Phase = 1): { frame: string; flat: boolean } {
  const raw = BLOCK_FRAME[kind];
  return { frame: isCustomTile(raw) ? raw : themed(raw, phase), flat: FLAT.has(kind) };
}

/**
 * A block's frame on this tick: spikes and flame vents cycle with the beat, spent debris shows as
 * soot, and once traps are off its button shows pressed and its chest open.
 */
export function blockFrame(b: Block, tick: number, trapsOff: boolean, phase: Phase = 1): string {
  if (b.kind === 'spikes') return SPIKE_FRAMES[spikeStage(tick, b.phase, trapsOff)];
  if (b.kind === 'vent') return `tile_vent_${spikeStage(tick, b.phase, trapsOff)}`;
  if (b.kind === 'debris' && b.spent) return 'tile_soot';
  if (b.kind === 'button' && trapsOff) return BUTTON_DOWN;
  if (b.kind === 'chest' && trapsOff) return CHEST_OPEN[2];
  const raw = BLOCK_FRAME[b.kind];
  return isCustomTile(raw) ? raw : themed(raw, phase);
}
