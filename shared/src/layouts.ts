import { CRATE_HP } from './constants';
import type { Block, BlockKind, Dir, Role } from './types';

/**
 * A handmade room: the 13×7 tiles inside the walls, one string per row. Layout cell
 * (lc, lr) is room tile (lc + 1, lr + 1).
 *
 * Legend: `.` floor, `#` rock, `c` crate, `o` pit, `^` spikes; enemy slots (on floor):
 * `w` walker, `s` shooter, `f` flyer, `h` heavy, `z` swarm (three small ones).
 *
 * Rules (checked by test/layouts.test.ts for every layout in all four mirrors): the tile
 * in front of each door is plain floor; every tile that is not a rock, crate or pit is
 * reachable from the doors; slots weigh tier + 2 in all; no spawn within 40 px of a door.
 */
export interface Layout {
  /** 1 for rooms one door from the start, 2 for two, 3 for deeper rooms. */
  tier: 1 | 2 | 3;
  grid: readonly string[];
}

/** How much each slot counts toward a room's enemy budget (a swarm is three weak enemies). */
export const SLOT_WEIGHT: Record<Role, number> = { walker: 1, shooter: 1, flyer: 1, heavy: 1, swarm: 2 };

/** Where a swarm slot's three enemies stand, in px from the slot's tile centre: their bodies stay inside that tile. */
export const SWARM_OFFSETS: readonly (readonly [number, number])[] = [[-4, -3], [4, -3], [0, 4]];

const BLOCK: Record<string, BlockKind> = {
  '#': 'rock', c: 'crate', o: 'pit', '^': 'spikes', x: 'spikes', y: 'spikes', b: 'button', k: 'chest',
  U: 'turret', D: 'turret', L: 'turret', R: 'turret',
};
const PHASE: Record<string, 0 | 1> = { x: 0, y: 1 };
const AIM: Record<string, Dir> = { U: 'up', D: 'down', L: 'left', R: 'right' };
const SWAP_X: Record<string, string> = { L: 'R', R: 'L' };
const SWAP_Y: Record<string, string> = { U: 'D', D: 'U' };
const SLOT: Record<string, Role> = { w: 'walker', s: 'shooter', f: 'flyer', h: 'heavy', z: 'swarm' };

export const LAYOUTS: readonly Layout[] = [
  { tier: 1, grid: [
    '.............',
    '..#.......#..',
    '....w...w....',
    '...f.........',
    '.............',
    '..#.......#..',
    '.............',
  ] },
  { tier: 1, grid: [
    '.............',
    '.............',
    '...c.....c...',
    '...c..w..c...',
    '...c.....c...',
    '.........z...',
    '.............',
  ] },
  { tier: 1, grid: [
    '..f..........',
    '.............',
    '....ooooo....',
    '....ooooo....',
    '....ooooo....',
    '.............',
    '..w.......w..',
  ] },
  { tier: 1, grid: [
    '...z.........',
    '.............',
    '..^^^...^^^..',
    '.............',
    '..^^^...^^^..',
    '.............',
    '.........w...',
  ] },
  { tier: 1, grid: [
    'cc.........cc',
    'c...........c',
    '....w....w...',
    '......f......',
    '.............',
    'c...........c',
    'cc.........cc',
  ] },
  { tier: 1, grid: [
    '..........f..',
    '...#.....#...',
    '.............',
    '...#..z..#...',
    '.............',
    '...#.....#...',
    '.............',
  ] },
  { tier: 1, grid: [
    '.............',
    '.ooo.....ooo.',
    '.............',
    '...w..f..w...',
    '.............',
    '.ooo.....ooo.',
    '.............',
  ] },
  { tier: 1, grid: [
    '..........z..',
    '.............',
    '...ccc.ccc...',
    '...c..f..c...',
    '...ccc.ccc...',
    '.............',
    '.............',
  ] },
  { tier: 2, grid: [
    '.............',
    '..#.......#..',
    '..#.s...s.#..',
    '.............',
    '..#.w...w.#..',
    '..#.......#..',
    '.............',
  ] },
  { tier: 2, grid: [
    '..........f..',
    '..ooooooooo..',
    '..o.......o..',
    '..o...s...o..',
    '..o.......o..',
    '..oooo.oooo..',
    '..w.......w..',
  ] },
  { tier: 2, grid: [
    '..s.......s..',
    '..ccc...ccc..',
    '.............',
    '....w...w....',
    '.............',
    '.............',
    '.............',
  ] },
  { tier: 2, grid: [
    '.............',
    '...s.^.^.s...',
    '.....^.^.....',
    '....^...^....',
    '.....^.^.....',
    '...w.^.^.w...',
    '.............',
  ] },
  { tier: 2, grid: [
    '.............',
    '.#.#.....#.#.',
    '.............',
    '...s..z..s...',
    '.............',
    '.#.#.....#.#.',
    '.............',
  ] },
  { tier: 2, grid: [
    '.............',
    '.cc.......cc.',
    '.c..s...s..c.',
    '.............',
    '.c..w...w..c.',
    '.cc.......cc.',
    '.............',
  ] },
  { tier: 2, grid: [
    '.............',
    '..f.......f..',
    '.ooo.....ooo.',
    '.............',
    '.ooo.....ooo.',
    '...s.....s...',
    '.............',
  ] },
  { tier: 2, grid: [
    '.............',
    '...s.....s...',
    '....##.##....',
    '....#...#....',
    '....##.##....',
    '...w.....w...',
    '.............',
  ] },
  { tier: 3, grid: [
    '.............',
    '..#.......#..',
    '..#.s...s.#..',
    '......h......',
    '..#.w...w.#..',
    '..#.......#..',
    '.............',
  ] },
  { tier: 3, grid: [
    '.h.........w.',
    '...ccc.ccc...',
    '...c.....c...',
    '...c.s.s.c...',
    '...c.....c...',
    '...ccc.ccc...',
    '...........h.',
  ] },
  { tier: 3, grid: [
    '.............',
    '.oof.....foo.',
    '.oo.......oo.',
    '....h...h....',
    '.oo.......oo.',
    '.oos......oo.',
    '.............',
  ] },
  { tier: 3, grid: [
    '.............',
    '.^^^^...^^^^.',
    '.^.h.....h.^.',
    '......w......',
    '.^.s.....s.^.',
    '.^^^^...^^^^.',
    '.............',
  ] },
  { tier: 3, grid: [
    '.............',
    '.#.........#.',
    '..#.s...s.#..',
    '......f......',
    '..#.h...h.#..',
    '.#.........#.',
    '.............',
  ] },
  { tier: 3, grid: [
    '.............',
    '.ooooo.ooooo.',
    '....s...s....',
    '......h......',
    '....w...w....',
    '.ooooo.ooooo.',
    '.............',
  ] },
  { tier: 3, grid: [
    '..........f..',
    '..c.c...c.c..',
    '.............',
    '...h..z..h...',
    '.............',
    '..c.c...c.c..',
    '.............',
  ] },
  { tier: 3, grid: [
    '.............',
    '...#.....#...',
    '...#.....#...',
    '......s......',
    '...#.....#...',
    '...#.....#...',
    '...z.....z...',
  ] },
  { tier: 3, grid: [
    '..h.......h..',
    '.............',
    '...o.....o...',
    '...o..s..o...',
    '...o.....o...',
    '.............',
    '...w.....w...',
  ] },
];

/** The item room: a rock in each inner corner, the rest open for the two choices. */
export const ITEM_ROOM_GRID: readonly string[] = [
  '#...........#',
  '.............',
  '.............',
  '.............',
  '.............',
  '.............',
  '#...........#',
];

/** The grid flipped left-right and/or top-bottom; dart traps turn with it. */
export function mirrorGrid(grid: readonly string[], flipX: boolean, flipY: boolean): string[] {
  let rows = flipY ? [...grid].reverse().map((r) => [...r].map((ch) => SWAP_Y[ch] ?? ch).join('')) : [...grid];
  if (flipX) rows = rows.map((r) => [...r].reverse().map((ch) => SWAP_X[ch] ?? ch).join(''));
  return rows;
}

/**
 * Challenge rooms: a trap path from the only door to a floor button, with the chest beside
 * it. Extra legend: `x`/`y` rhythmic spikes up in opposite halves of the beat, `b` button,
 * `k` chest, `U`/`D`/`L`/`R` a dart trap shooting that way. Authored with the door at the
 * bottom (`down`) or on the left (`left`); challengeGrid turns them to the real door.
 */
export const CHALLENGE_LAYOUTS: readonly { door: 'down' | 'left'; grid: readonly string[] }[] = [
  { door: 'down', grid: [
    'bkooooooooooo',
    '.DoooDoooDooo',
    '.............',
    'o#ooo#ooo#oo.',
    '.x.y.x.y.x.y.',
    '.oooooooooooo',
    '.............',
  ] },
  { door: 'down', grid: [
    'ooooooooookbo',
    'Roooooooooo.o',
    'oooooooooooyo',
    'Roooooooooo.o',
    'oooooooooooxo',
    'ooooooooooo.o',
    '.............',
  ] },
  { door: 'left', grid: [
    '.o...obkooooo',
    '.oxo.o.oooooo',
    '.o.#.Lyoooooo',
    '.oyo.o.oooooo',
    '.o.#.Lxoooooo',
    '.oxo.o.oooooo',
    '...o...oooooo',
  ] },
  { door: 'left', grid: [
    'oooooooDoooDo',
    '.....oooooooo',
    '.....x.y.x.yk',
    '.....y.x.y.xb',
    '.....x.y.x.y.',
    '.....oo#ooo#o',
    '.....oooooooo',
  ] },
];

/**
 * Challenge layout `index` turned so its door is `door` (`up` flips a `down` layout top to
 * bottom, `right` flips a `left` one left to right); `flip` mirrors it along the other axis.
 */
export function challengeGrid(index: number, door: Dir, flip: boolean): string[] {
  const l = CHALLENGE_LAYOUTS[index];
  const vertical = door === 'down' || door === 'up';
  if (vertical !== (l.door === 'down')) throw new Error(`challenge layout ${index} has its door ${l.door}, not ${door}`);
  return vertical ? mirrorGrid(l.grid, flip, door === 'up') : mirrorGrid(l.grid, door === 'right', flip);
}

/** A grid's blocks and enemy slots, row by row, in room tile coordinates. */
export function parseGrid(grid: readonly string[]): { blocks: Block[]; slots: { role: Role; col: number; row: number }[] } {
  const blocks: Block[] = [];
  const slots: { role: Role; col: number; row: number }[] = [];
  grid.forEach((line, lr) => [...line].forEach((ch, lc) => {
    const col = lc + 1, row = lr + 1;
    const kind = BLOCK[ch];
    if (kind === 'crate') blocks.push({ col, row, kind, hp: CRATE_HP });
    else if (PHASE[ch] !== undefined) blocks.push({ col, row, kind: 'spikes', phase: PHASE[ch] });
    else if (AIM[ch]) blocks.push({ col, row, kind: 'turret', dir: AIM[ch] });
    else if (kind) blocks.push({ col, row, kind });
    else if (SLOT[ch]) slots.push({ role: SLOT[ch], col, row });
  }));
  return { blocks, slots };
}
