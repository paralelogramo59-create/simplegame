/**
 * What goes where in a room besides its tiles and obstacles: torches, banners, rugs, decals, and the
 * furniture and folk of the special rooms. Pure data, the same for the same room every time, with
 * nothing on a door, an obstacle or where a pickup lies; dressing.ts draws it.
 */
import {
  CHOICE_SPOTS, DOOR_FRONT, ROOM_COLS, ROOM_H, ROOM_ROWS, ROOM_W, SACRIFICE_SPOT, SHOP_SPOTS, TILE, createRng,
  type Block, type Dir, type Phase, type RoomKind,
} from '@simplegame/shared';

export type Decal = 'bones' | 'skull' | 'rubble' | 'moss' | 'stain' | 'coins';

/** Positions are in room px, from the room's top-left corner. */
export type Prop =
  /** A flame on the top wall (`x` is its centre); `big` is a bowl of fire. */
  | { t: 'torch'; x: number; big?: boolean }
  | { t: 'banner'; x: number }
  /** Cloth over the top wall, above the keeper's counter. */
  | { t: 'awning'; x: number; w: number }
  | { t: 'rug'; x: number; y: number; w: number; h: number; style: 'treasure' | 'shop' | 'boss' }
  /** A circle on the floor: the boss's arena, or a ritual circle with a star in it. */
  | { t: 'ring'; x: number; y: number; r: number; star: boolean }
  | { t: 'counter'; x: number; y: number; w: number; h: number }
  | { t: 'altar'; x: number; y: number }
  | { t: 'candle'; x: number; y: number }
  /** A shopkeeper (feet at y) and a devil clerk (floats around y). */
  | { t: 'keeper'; x: number; y: number }
  | { t: 'imp'; x: number; y: number }
  | { t: 'decal'; kind: Decal; x: number; y: number };

export interface DressPlan {
  props: Prop[];
  /** A multiply tint for each tile of the room (rows x cols); the walls stay white. */
  tint: number[][];
  /** The dark edges of the room. */
  vignette: { color: number; alpha: number };
  /** The colour of the room's torches and the light they cast. */
  light: number;
}

export interface RoomLook {
  kind: RoomKind;
  /** The doors the room has. */
  doors: readonly Dir[];
  blocks: readonly Block[];
  seed: number;
  roomId: number;
  phase: Phase;
}

/** Torch light of each phase: warm cellar, green sewer, red forge, golden library. */
const PHASE_LIGHT: Record<Phase, number> = { 1: 0xffa94d, 2: 0x7fe8b0, 3: 0xff6a3d, 4: 0xffd27a };

/** Where torches and banners may hang on the top wall: clear of the door and of the hearts and the coin pill drawn over the corners. */
const WALL_COLS = [3, 4, 5, 9, 10, 11];
const DECALS: Decal[] = ['bones', 'skull', 'rubble', 'moss', 'stain', 'rubble', 'moss'];

const channel = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));
const rgb = (r: number, g: number, b: number): number => (channel(r) << 16) | (channel(g) << 8) | channel(b);

/** How the floor of a kind of room is tinted (a multiply: red, green, blue of the brightest tile). */
const FLOOR_TONE: Partial<Record<RoomKind, [number, number, number]>> = {
  item: [1, 0.96, 0.84],
  shop: [1, 0.94, 0.8],
  sacrifice: [1, 0.66, 0.66],
  boss: [0.95, 0.78, 0.78],
  rush: [0.95, 0.78, 0.78],
  challenge: [1, 0.84, 0.84],
  ambush: [1, 0.86, 0.76],
};
const VIGNETTE: Partial<Record<RoomKind, { color: number; alpha: number }>> = {
  item: { color: 0x120c04, alpha: 0.45 },
  shop: { color: 0x120a04, alpha: 0.45 },
  sacrifice: { color: 0x2a0408, alpha: 0.7 },
  boss: { color: 0x14040a, alpha: 0.7 },
  rush: { color: 0x14040a, alpha: 0.7 },
  challenge: { color: 0x14060a, alpha: 0.6 },
  ambush: { color: 0x200a04, alpha: 0.62 },
};
const LIGHT: Partial<Record<RoomKind, number>> = { item: 0xffe08a, shop: 0xffc060, sacrifice: 0xff3030, boss: 0xff6a3d, rush: 0xff6a3d, challenge: 0xff6050, ambush: 0xff9248 };

export function planRoom(look: RoomLook): DressPlan {
  const rng = createRng((look.seed ^ Math.imul(look.roomId + 1, 0x9e3779b9) ^ 0x2f6e2b1) >>> 0);
  const props: Prop[] = [];
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
  const wallX = (col: number): number => col * TILE + TILE / 2;
  const { kind } = look;

  // Walls: torches, and cloth.
  if (kind === 'boss' || kind === 'rush') {
    for (const col of [3, 5, 9, 11]) props.push({ t: 'torch', x: wallX(col), big: true });
    for (const col of [4, 10]) props.push({ t: 'banner', x: wallX(col) });
  } else if (kind === 'item' || kind === 'shop' || kind === 'sacrifice' || kind === 'ambush') {
    for (const col of [3, 11]) props.push({ t: 'torch', x: wallX(col), ...(kind === 'ambush' ? { big: true } : {}) });
    if (kind === 'shop') props.push({ t: 'awning', x: ROOM_W / 2 - 48, w: 96 });
    if (kind === 'ambush') for (const col of [4, 10]) props.push({ t: 'banner', x: wallX(col) });
  } else {
    const first = pick(WALL_COLS);
    const second = pick(WALL_COLS.filter((c) => Math.abs(c - first) >= 3));
    for (const col of [first, second]) props.push({ t: 'torch', x: wallX(col) });
    if (kind === 'normal' && rng() < 0.35) props.push({ t: 'banner', x: wallX(pick(WALL_COLS.filter((c) => c !== first && c !== second))) });
  }

  // Floor: rugs and rings, and the furniture and folk of the special rooms.
  if (kind === 'item') {
    const [left, right] = CHOICE_SPOTS;
    props.push({ t: 'rug', x: left.x - 32, y: left.y - 16, w: right.x - left.x + 64, h: 52, style: 'treasure' });
  } else if (kind === 'shop') {
    const [left, right] = SHOP_SPOTS.items;
    const heart = SHOP_SPOTS.heart;
    props.push({ t: 'rug', x: heart.x - 80, y: heart.y - 24, w: 160, h: 44, style: 'shop' });
    props.push({ t: 'counter', x: left.x - 26, y: left.y - 6, w: right.x - left.x + 52, h: 14 });
    props.push({ t: 'keeper', x: ROOM_W / 2, y: left.y - 6 });
    props.push({ t: 'decal', kind: 'coins', x: left.x - 18, y: left.y + 2 });
    props.push({ t: 'decal', kind: 'coins', x: right.x + 18, y: right.y + 2 });
  } else if (kind === 'sacrifice') {
    const at = { x: SACRIFICE_SPOT.x, y: SACRIFICE_SPOT.y + 8 };
    props.push({ t: 'ring', x: at.x, y: at.y, r: 36, star: true });
    props.push({ t: 'altar', x: at.x, y: at.y });
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) * Math.PI) / 4;
      props.push({ t: 'candle', x: Math.round(at.x + Math.cos(a) * 42), y: Math.round(at.y + Math.sin(a) * 42) });
    }
    props.push({ t: 'imp', x: at.x + 58, y: at.y - 14 });
  } else if (kind === 'ambush') {
    props.push({ t: 'ring', x: ROOM_W / 2, y: ROOM_H / 2, r: 34, star: false });
  } else if (kind === 'boss' || kind === 'rush') {
    props.push({ t: 'ring', x: ROOM_W / 2, y: ROOM_H / 2, r: 42, star: false });
    for (const dir of look.doors) {
      const vertical = dir === 'up' || dir === 'down';
      const x0 = vertical ? ROOM_W / 2 - 12 : dir === 'left' ? TILE : ROOM_W / 2;
      const y0 = vertical ? (dir === 'up' ? TILE : ROOM_H / 2) : ROOM_H / 2 - 12;
      const w = vertical ? 24 : ROOM_W / 2 - TILE;
      const h = vertical ? ROOM_H / 2 - TILE : 24;
      props.push({ t: 'rug', x: x0, y: y0, w, h, style: 'boss' });
    }
  }

  // Decals lie on floor tiles that hold nothing and are not in front of a door.
  const blocked = new Set(look.blocks.map((b) => `${b.col},${b.row}`));
  for (const dir of look.doors) blocked.add(`${DOOR_FRONT[dir].col},${DOOR_FRONT[dir].row}`);
  const count = kind === 'normal' ? 4 + Math.floor(rng() * 4) : kind === 'start' ? 3 : kind === 'challenge' ? 2 : 0;
  for (let n = 0, tries = 0; n < count && tries < 60; tries++) {
    const col = 1 + Math.floor(rng() * (ROOM_COLS - 2)), row = 1 + Math.floor(rng() * (ROOM_ROWS - 2));
    if (blocked.has(`${col},${row}`)) continue;
    blocked.add(`${col},${row}`);
    props.push({ t: 'decal', kind: pick(DECALS), x: col * TILE + 2 + Math.floor(rng() * 8), y: row * TILE + 3 + Math.floor(rng() * 8) });
    n++;
  }

  // Floor tint: a little patchy noise so the grid stops reading as a grid.
  const tone = FLOOR_TONE[kind] ?? [1, 1, 1];
  const phaseA = rng() * 6, phaseB = rng() * 6;
  const tint: number[][] = [];
  for (let r = 0; r < ROOM_ROWS; r++) {
    const row: number[] = [];
    for (let c = 0; c < ROOM_COLS; c++) {
      const wall = r === 0 || r === ROOM_ROWS - 1 || c === 0 || c === ROOM_COLS - 1;
      const noise = 0.85 + 0.09 * rng() + 0.04 * (Math.sin(c * 0.9 + phaseA) + Math.sin(r * 1.3 + phaseB)) / 2 + 0.03;
      row.push(wall ? 0xffffff : rgb(255 * noise * tone[0], 255 * noise * tone[1], 255 * noise * tone[2]));
    }
    tint.push(row);
  }

  return { props, tint, vignette: VIGNETTE[kind] ?? { color: 0x080510, alpha: 0.55 }, light: LIGHT[kind] ?? PHASE_LIGHT[look.phase] };
}
