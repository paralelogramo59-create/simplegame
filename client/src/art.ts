/** The atlas has 4 texels per world pixel: more detail at the same world size. */
export const ART_SCALE = 4;

/** Scale for an atlas sprite drawn at `worldScale` times its original size (1 = as before). */
export function artScale(worldScale = 1): number {
  return worldScale / ART_SCALE;
}
