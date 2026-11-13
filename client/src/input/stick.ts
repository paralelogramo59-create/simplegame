export const DEAD_ZONE = 0.15;

/**
 * Converts a drag from (originX, originY) to the pointer into a stick vector.
 * Offset is divided by radius; inside DEAD_ZONE it is zero; beyond length 1 it is clamped.
 */
export function stickVector(
  originX: number,
  originY: number,
  pointerX: number,
  pointerY: number,
  radius: number,
): { x: number; y: number } {
  const x = (pointerX - originX) / radius;
  const y = (pointerY - originY) / radius;
  const len = Math.hypot(x, y);
  if (len < DEAD_ZONE) return { x: 0, y: 0 };
  return len > 1 ? { x: x / len, y: y / len } : { x, y };
}
