/** The text of a damage number: whole numbers plain, fractions with one decimal (0.5, 1.3). */
export function damageLabel(amount: number): string {
  const rounded = Math.round(amount * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
}

/** How full a boss's health bar is, 0 to 1 (an empty or broken max shows empty). */
export function bossBarFill(hp: number, max: number): number {
  if (!(max > 0) || !Number.isFinite(hp)) return 0;
  return Math.max(0, Math.min(1, hp / max));
}

export interface BossLagState {
  /** Trailing damage-ghost bar fill, 0..1. */
  lag: number;
  /** Hold timer (ms) before the ghost bar begins catching up to `fill`. */
  holdMs: number;
  /** Brief flash intensity (0..1) on the bar frame when damaged. */
  flash: number;
}

/**
 * Advances the boss bar's trailing damage-lag ghost fill (Enter the Gungeon / Hades style).
 * Holds briefly right after a chunk of damage so rapid hits accumulate visually, then glides down.
 */
export function stepBossLag(state: BossLagState, fill: number, deltaMs: number): BossLagState {
  const dt = Math.max(0, Math.min(100, deltaMs));
  let { lag, holdMs, flash } = state;
  if (fill > lag) {
    lag = fill;
    holdMs = 0;
  } else if (fill < lag - 0.002) {
    if (holdMs > 0) {
      holdMs = Math.max(0, holdMs - dt);
    } else {
      const rate = 0.55 + (lag - fill) * 1.4;
      lag = Math.max(fill, lag - (rate * dt) / 1000);
    }
  } else {
    lag = fill;
    holdMs = 0;
  }
  flash = Math.max(0, flash - dt / 180);
  return { lag, holdMs, flash };
}

export interface DamagePopSpec {
  label: string;
  size: number;
  color: string;
  driftX: number;
  riseY: number;
  popScale: number;
  durationMs: number;
}

/** Visual styling and arc trajectory for a floating damage number so rapid hits fan out legibly. */
export function damagePopSpec(amount: number, opts: { boss?: boolean; crit?: boolean; rand?: number } = {}): DamagePopSpec {
  const rand = opts.rand ?? 0.5;
  const spread = (rand * 2 - 1);
  const label = opts.crit ? `${damageLabel(amount)}!` : damageLabel(amount);
  if (opts.crit) {
    return {
      label,
      size: opts.boss ? 34 : 28,
      color: '#ffe066',
      driftX: Math.round(spread * 28),
      riseY: 56,
      popScale: 1.55,
      durationMs: 640,
    };
  }
  if (opts.boss) {
    return {
      label,
      size: 28,
      color: '#ffd573',
      driftX: Math.round(spread * 24),
      riseY: 50,
      popScale: 1.32,
      durationMs: 560,
    };
  }
  return {
    label,
    size: 22,
    color: '#fff6e6',
    driftX: Math.round(spread * 20),
    riseY: 42,
    popScale: 1.25,
    durationMs: 490,
  };
}
