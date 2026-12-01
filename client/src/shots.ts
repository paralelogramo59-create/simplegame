import type { ItemId } from '@simplegame/shared';

/** What a shot looks like: the default orb, the enemy glob, or the look of an item. */
export type ShotLook =
  | 'default' | 'enemy' | 'sauce' | 'pebble' | 'grape' | 'tooth' | 'brick' | 'marble' | 'gum' | 'eye' | 'skewer' | 'dart';

/** Every look, each a 28x28 frame in the atlas. */
export const SHOT_LOOKS: ShotLook[] = ['default', 'enemy', 'sauce', 'pebble', 'grape', 'tooth', 'brick', 'marble', 'gum', 'eye', 'skewer', 'dart'];

/** The items that change how your shots look. */
export const SHOT_LOOK: Partial<Record<ItemId, ShotLook>> = {
  pimenta: 'sauce',
  estilingue: 'pebble',
  trevo: 'grape',
  agulha: 'tooth',
  bigorna: 'brick',
  lupa: 'marble',
  ricochete: 'gum',
  teleguiado: 'eye',
  arco: 'skewer',
};

/** The look of the last shot-changing item in pick order, or the default orb. */
export function shotLook(items: readonly string[]): ShotLook {
  for (let i = items.length - 1; i >= 0; i--) {
    const look = SHOT_LOOK[items[i] as ItemId];
    if (look) return look;
  }
  return 'default';
}

/** Long shots turn to face where they fly; round ones don't. */
export function rotates(look: ShotLook): boolean {
  return look === 'tooth' || look === 'skewer' || look === 'dart';
}

export function shotFrame(look: ShotLook): string {
  return `shot_${look}`;
}
