import { BOT_LEVELS, type BotLevel } from '@simplegame/shared';

const KEY = 'simplegame.botLevel';

export const LEVEL_LABEL: Record<BotLevel, string> = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' };

/** The level picked last time on this phone; Normal when there is none, it is junk, or storage throws. */
export function readBotLevel(storage: Pick<Storage, 'getItem'> | null): BotLevel {
  try {
    const raw = storage?.getItem(KEY);
    return BOT_LEVELS.find((l) => l === raw) ?? 'normal';
  } catch {
    return 'normal';
  }
}

export function saveBotLevel(storage: Pick<Storage, 'setItem'> | null, level: BotLevel): void {
  try {
    storage?.setItem(KEY, level);
  } catch { /* not persisted */ }
}
