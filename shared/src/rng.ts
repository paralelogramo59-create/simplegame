/** One mulberry32 step: advances the 32-bit state, returns [next state, float in [0, 1)]. */
function mulberry32(a: number): [number, number] {
  const next = (a + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [next, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}

/** mulberry32: small, fast, deterministic. Returns floats in [0, 1). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    const [next, value] = mulberry32(a);
    a = next;
    return value;
  };
}

/** Same generator, with its state stored in a plain field so it can live in game state. */
export function rand(state: { rng: number }): number {
  const [next, value] = mulberry32(state.rng >>> 0);
  state.rng = next;
  return value;
}
