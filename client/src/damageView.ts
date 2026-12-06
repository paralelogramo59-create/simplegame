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
