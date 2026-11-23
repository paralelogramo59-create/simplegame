export function isPortrait(width: number, height: number): boolean {
  return height > width;
}

/**
 * The game is landscape-only: a phone or tablet held upright is asked to rotate. Not a
 * computer, even one with a touchscreen, whose window may simply be tall.
 */
export function askToRotate(os: { android: boolean; iOS: boolean }, width: number, height: number): boolean {
  return (os.android || os.iOS) && isPortrait(width, height);
}
