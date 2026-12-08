/**
 * What the build's mechanics look like on screen, as plain data: the statuses a body carries (a flame,
 * a drop, a snowflake...), their colours, and the words that float up when a reaction or a trigger goes
 * off. mechanicsView.ts draws them.
 */
import { elementsOf, type Element, type Fx, type SimEvent, type Stats } from '@simplegame/shared';

/** The statuses a body can carry, most telling first: the order icons are listed in and the tint is picked in. */
export const STATUSES = ['frozen', 'burn', 'poison', 'shock', 'ice', 'mark', 'fear', 'oil', 'wet'] as const;
export type Status = (typeof STATUSES)[number];

/** The statuses on a body right now, most telling first. */
export function statusesOf(fx: Fx | undefined): Status[] {
  if (!fx) return [];
  return STATUSES.filter((s) => (fx[s] ?? 0) > 0);
}

/** The colour of each status: its icon, the dots it gives off. */
export const STATUS_COLOR: Record<Status, number> = {
  frozen: 0x9fe6ff, burn: 0xff7a2a, poison: 0x7ee05a, shock: 0xffe84a, ice: 0x6cc4f0,
  mark: 0xff4a5a, fear: 0xc07af0, oil: 0x8a7aa8, wet: 0x4a9aff,
};

/** What a body is multiplied by while it carries a status (a pale version of the status colour). */
export const STATUS_TINT: Record<Status, number> = {
  frozen: 0x70b8ff, burn: 0xffa070, poison: 0xa0f090, shock: 0xfff0a0, ice: 0xb8dcff,
  mark: 0xff9090, fear: 0xd0a0ff, oil: 0x9080b0, wet: 0xa8c4ff,
};

/** How many icons hang over a body at most; the rest are still in its tint. */
export const MAX_ICONS = 3;

/** The tint of a body that carries these statuses (the most telling one), or none. */
export function statusTint(list: readonly Status[]): number | undefined {
  return list.length > 0 ? STATUS_TINT[list[0]] : undefined;
}

/** Each status as 7x7 pixels: `a` the status colour, `b` its highlight, `.` nothing. Drawn with a dark outline. */
export const STATUS_ICON: Record<Status, readonly string[]> = {
  burn: ['...a...', '..aaa..', '.aabaa.', '.abbba.', 'aabbbaa', 'aabbbaa', '.aaaaa.'],
  poison: ['...a...', '..aaa..', '..aba..', '.aabaa.', '.abbba.', '.aabaa.', '..aaa..'],
  ice: ['...a...', '.a.a.a.', '..aba..', 'aabbbaa', '..aba..', '.a.a.a.', '...a...'],
  frozen: ['..aaa..', '.abbba.', 'aabbbaa', 'aabbbaa', 'aabbbaa', '.abbba.', '..aaa..'],
  shock: ['....aab', '...aab.', '..aab..', '.aaaaa.', '...aa..', '..aa...', '.a.....'],
  wet: ['.......', '.aa.aa.', 'a..a..a', '.......', '.aa.aa.', 'a..a..a', '.......'],
  oil: ['.......', '..aaa..', '.abbaa.', 'aabaaaa', 'aaaaaaa', '.aaaaa.', '..aaa..'],
  mark: ['...a...', '...a...', '.......', 'aa.b.aa', '.......', '...a...', '...a...'],
  fear: ['..aaa..', '..aaa..', '..aaa..', '..aaa..', '.......', '..aaa..', '..aaa..'],
};

/** What each element glows like (an element is also a status: they share their colours). */
const ELEMENT_GLOW: Record<Element, number> = {
  fire: 0xff8a3a, poison: 0x86e05a, ice: 0x7cd0ff, shock: 0xffe84a,
  wet: STATUS_COLOR.wet, oil: STATUS_COLOR.oil, fear: STATUS_COLOR.fear, mark: STATUS_COLOR.mark,
};

/** The glow of a build's orbiting bodies: its first element's colour, or a plain white. */
export function orbitColor(stats: Stats): number {
  const first = elementsOf(stats)[0];
  return first ? ELEMENT_GLOW[first] : 0xdfe8ff;
}

/** A word that floats up over where something happened, and its colour. */
export interface Callout {
  text: string;
  /** CSS colour. */
  color: string;
  /** The same colour for the dots that burst. */
  dots: number;
  /** Bigger for a reaction than for a trigger. */
  size: number;
  /** The sound that goes with it. */
  sound: 'react' | 'fizzle' | null;
}

const GOOD = { color: '#ffe27a', dots: 0xffd24a };
const BAD = { color: '#ff7a7a', dots: 0xff4a4a };

/** What an event says on screen, or null for the ones that have only a picture (a close call, a critical hit). */
export function calloutFor(ev: SimEvent, streak = 0): Callout | null {
  switch (ev.t) {
    case 'react':
      return { text: ev.name.toUpperCase(), ...(ev.good ? GOOD : BAD), size: 26, sound: ev.good ? 'react' : 'fizzle' };
    case 'proc':
      return { text: ev.name.toUpperCase(), color: '#9fd8ff', dots: 0x7cc8ff, size: 28, sound: 'react' };
    case 'kill':
      return streak >= 2 ? { text: `×${streak}`, color: '#8fe08a', dots: 0x6fd26a, size: 20, sound: null } : null;
    default:
      return null;
  }
}
