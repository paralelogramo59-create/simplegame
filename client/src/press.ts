import type Phaser from 'phaser';

/**
 * Makes an object act only on a tap that started on it. Phaser fires 'pointerup' on
 * whatever is under the finger at release, so a thumb sliding off a stick onto a button
 * would otherwise press it.
 */
export function onTap(obj: Phaser.GameObjects.GameObject, handler: () => void): void {
  let pressed = false;
  obj.on('pointerdown', () => { pressed = true; });
  obj.on('pointerout', () => { pressed = false; });
  obj.on('pointerup', () => {
    if (!pressed) return;
    pressed = false;
    handler();
  });
}
