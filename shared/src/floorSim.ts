import { AMBUSH_COINS, AMBUSH_TRIGGER_DIST, BOSS_HP_SCALE, DEFAULT_STATS, DESCENT_BOSS_HP, DESCENT_HP, DESCENT_REST, DESCENT_TIER, DOOR_POINT, ENEMY, PLAYER_RADIUS, ROOM_H, ROOM_W, TILE, RUSH_BOSS_HP, RUSH_LEVELS, COIN_CHANCE, COIN_EXTRA_CHANCE, SACRIFICE_HP, SHOP_HEART_PRICE, SHOP_ITEM_PRICE, isBoss } from './constants';
import { freeSpot } from './blocks';
import { DIRS, OPPOSITE, generateFloor } from './floor';
import { ITEMS, computeStats } from './items';
import { LUCK_STEP } from './floorperks';
import { ARMOR_MAX, GROWTH_MAX } from './perks';
import { PHASE_HP, type Phase } from './phase';
import { rand } from './rng';
import { rushLayout } from './rush';
import { spawnEnemy, spawnFromSpec, step } from './sim';
import type { Block, Dir, FloorLayout, Input, ItemId, Pickup, Player, RoomKind, RoomState, Stats } from './types';

export const ENTER_GRACE = 15;
/** A challenge reward lies on show this long (ticks) before it can be taken. */
const CHEST_REVEAL_TICKS = 24;

/** Half-width of a door opening, in px from the door's centre line. */
export const DOOR_REACH = 8;
/** Centre distance at which the player takes a pickup. */
export const PICKUP_REACH = 10;
export const HEART_DROP_CHANCE = 1 / 3;
/** Magnet adds this much pickup reach (px) per point. */
export const MAGNET_REACH = 8;

/** What a priced pickup costs this build: the price less its discount, never under 1. */
export const priceOf = (stats: Stats, price: number): number => Math.max(1, price - Math.round(stats.discount));
export const HEART_HEAL = 2;
/** Stick push toward a door needed to walk through it. */
const PUSH_THRESHOLD = 0.3;
/** The item room's two choices sit this far left and right of the centre... */
const ITEM_CHOICE_DX = 40;
/** ...and above the side doors' row, so walking from a side door to the far one never crosses the near one. */
const ITEM_CHOICE_Y = 40;

/** Where the pickups on offer lie in each special room (room px), so the screen can dress the rooms around them. */
export const CHOICE_SPOTS: readonly { x: number; y: number }[] = [
  { x: ROOM_W / 2 - ITEM_CHOICE_DX, y: ITEM_CHOICE_Y },
  { x: ROOM_W / 2 + ITEM_CHOICE_DX, y: ITEM_CHOICE_Y },
];
export const SHOP_SPOTS = { items: [{ x: ROOM_W / 2 - 50, y: 56 }, { x: ROOM_W / 2 + 50, y: 56 }], heart: { x: ROOM_W / 2, y: 96 } } as const;
export const SACRIFICE_SPOT = { x: ROOM_W / 2, y: ROOM_H / 2 - 8 } as const;

export interface FloorState {
  layout: FloorLayout;
  roomId: number;
  /** The live room. Its player object carries over between rooms. */
  room: RoomState;
  items: ItemId[];
  stats: Stats;
  visited: boolean[];
  cleared: boolean[];
  /** Pickups left in each room when the player last left it. */
  saved: Omit<Pickup, 'id'>[][];
  /** Each room's obstacles; a room's live state uses this same array, so broken crates stay broken. */
  blocks: Block[][];
  /** Challenge rooms whose button was pressed: traps off, reward given. */
  solved: boolean[];
  /** Coins picked up (spent in the shop). */
  coins: number;
  /** Max health lost on the floors above (a descent's sacrifices), which the build keeps paying. */
  lost: number;
  finished: boolean;
  /** The room tick on which the floor was finished (a run's exact length). */
  finishedAt?: number;
}

export function createFloor(seed: number, phase: Phase = 1): FloorState {
  return floorFromLayout(generateFloor(seed, phase));
}

/** A descent goes this deep: one floor for each phase. */
export const DESCENT_FLOORS = 4;

/** What a player takes down to the next floor of a descent. */
export interface Carry {
  items: ItemId[];
  hp: number;
  armor: number;
  coins: number;
  lost: number;
  /** The one come-back from the dead (Codigo Secreto) was used on a floor above. */
  revived: boolean;
}

/** What the player of a floor takes down with them. */
export function carryOf(f: FloorState): Carry {
  const p = f.room.player;
  return { items: [...f.items], hp: p.hp, armor: p.armor ?? 0, coins: f.coins, lost: f.lost + heartsLost(f.layout, f.items), revived: p.revived === true };
}

/**
 * Floor `n` (1 to DESCENT_FLOORS) of the descent that started with `seed`: the phase of that depth and a floor of
 * its own, with what the player carries (the items, the coins, the armor, the health lost to sacrifices, whether the
 * come-back from the dead is spent, and at least half their health back). The floor never offers an item the player already holds.
 */
export function createDescentFloor(seed: number, n: number, carry?: Carry): FloorState {
  const layout = generateFloor((seed + n * 0x9e3779b1) >>> 0, n as Phase, DESCENT_TIER[n - 1] ?? 0);
  const owned = new Set(carry?.items);
  const f = floorFromLayout({ ...layout, descent: n, items: withoutOwned(layout.items, owned) }, carry?.lost ?? 0);
  if (!carry) return f;
  f.items = [...carry.items];
  f.coins = carry.coins;
  f.stats = computeStats(baseStats(f.layout, f.items, f.lost), f.items);
  f.room.player.hp = Math.min(f.stats.maxHp, Math.max(carry.hp, Math.ceil(f.stats.maxHp / 2)));
  if (carry.armor > 0) f.room.player.armor = Math.min(ARMOR_MAX, carry.armor);
  if (carry.revived) f.room.player.revived = true;
  return f;
}

/** The first eight of a floor's items (the ones it offers), with each one the player holds swapped for a spare of the same kind (rare or not). */
function withoutOwned(items: ItemId[], owned: ReadonlySet<ItemId>): ItemId[] {
  const out = [...items];
  for (let slot = 0; slot < 8; slot++) {
    if (!owned.has(out[slot])) continue;
    const rare = ITEMS[out[slot]].rare === true;
    const spare = out.findIndex((id, i) => i > 7 && !owned.has(id) && (ITEMS[id].rare === true) === rare);
    if (spare >= 0) [out[slot], out[spare]] = [out[spare], out[slot]];
  }
  return out;
}

/** A boss rush run: the item room, then the six bosses (see rush.ts). */
export function createRushFloor(seed: number, level: 0 | 1 | 2 = 0): FloorState {
  return floorFromLayout(rushLayout(seed, level));
}

/** Max health lost to the sacrifice room: one heart container once its item is in the build. */
export function heartsLost(layout: FloorLayout, items: readonly ItemId[]): number {
  return layout.sacrificeId !== undefined && items.includes(layout.items[7]) ? SACRIFICE_HP : 0;
}

/** The stats a run starts from: a boss rush's difficulty sets the starting health; the sacrifice takes a heart container, and so did the ones of the floors above. */
function baseStats(layout: FloorLayout, items: readonly ItemId[] = [], lost = 0): Stats {
  const maxHp = (layout.rush ? RUSH_LEVELS[layout.level ?? 0].hp : DEFAULT_STATS.maxHp) - heartsLost(layout, items) - lost;
  return { ...DEFAULT_STATS, maxHp };
}

function floorFromLayout(layout: FloorLayout, lost = 0): FloorState {
  const stats = computeStats(baseStats(layout, [], lost), []);
  const n = layout.rooms.length;
  const saved: FloorState['saved'] = layout.rooms.map(() => []);
  saved[layout.itemRoomId] = [
    { kind: 'item', item: layout.items[0], ...CHOICE_SPOTS[0], choice: 1 },
    { kind: 'item', item: layout.items[1], ...CHOICE_SPOTS[1], choice: 1 },
  ];
  // The optional extra rooms start with their pickups laid out: a shop (two items and a heart for coins)
  // and a sacrifice room (a rare item for a heart container).
  const [, , , , , shopA, shopB, sacrificeItem] = layout.items;
  if (layout.shopId !== undefined) {
    saved[layout.shopId] = [
      { kind: 'item', item: shopA, ...SHOP_SPOTS.items[0], price: SHOP_ITEM_PRICE, pay: 'coin' },
      { kind: 'item', item: shopB, ...SHOP_SPOTS.items[1], price: SHOP_ITEM_PRICE, pay: 'coin' },
      { kind: 'heart', ...SHOP_SPOTS.heart, price: SHOP_HEART_PRICE, pay: 'coin' },
    ];
  }
  if (layout.sacrificeId !== undefined) {
    saved[layout.sacrificeId] = [{ kind: 'item', item: sacrificeItem, ...SACRIFICE_SPOT, price: SACRIFICE_HP, pay: 'heart' }];
  }
  const player: Player = { x: ROOM_W / 2, y: ROOM_H / 2, hp: stats.maxHp, fireCooldown: 0, invuln: 0 };
  const f: FloorState = {
    layout,
    roomId: layout.startId,
    room: undefined as unknown as RoomState,
    items: [],
    stats,
    visited: new Array(n).fill(false),
    cleared: new Array(n).fill(false),
    saved,
    blocks: layout.rooms.map((r) => r.blocks.map((b) => ({ ...b }))),
    solved: new Array(n).fill(false),
    coins: 0,
    lost,
    finished: false,
  };
  f.room = buildRoom(f, layout.startId, player, 0);
  return f;
}

/** The optional dead-end rooms (they never count toward the floor's progress). */
const EXTRA_KINDS: readonly RoomKind[] = ['challenge', 'shop', 'sacrifice', 'ambush'];

/** Rooms cleared so far, not counting the optional rooms (the rival sees this out of FLOOR_ROOMS). */
export function clearedRooms(f: FloorState): number {
  return f.cleared.filter((c, i) => c && !EXTRA_KINDS.includes(f.layout.rooms[i].kind)).length;
}

/** Leaves the current room (keeping its pickups) and enters another, arriving through `from`. */
export function enterRoom(f: FloorState, roomId: number, from: Dir | null): void {
  f.saved[f.roomId] = f.room.pickups.map(({ id: _id, ...rest }) => rest);
  const player = f.room.player;
  // A charge and warp cooldown do not carry from one room into the next.
  player.charge = 0;
  player.warpCd = 0;
  if (from) {
    player.x = DOOR_POINT[from].x;
    player.y = DOOR_POINT[from].y;
  }
  f.roomId = roomId;
  f.room = buildRoom(f, roomId, player, f.room.tick);
}

function buildRoom(f: FloorState, roomId: number, player: Player, tick: number): RoomState {
  const spec = f.layout.rooms[roomId];
  const hpScale = PHASE_HP[f.layout.phase] * (f.layout.descent ? DESCENT_HP[f.layout.descent - 1] : 1);
  const bossScale = BOSS_HP_SCALE * (f.layout.descent ? DESCENT_BOSS_HP[f.layout.descent - 1] : 1);
  const room: RoomState = {
    tick,
    player,
    enemies: [],
    bullets: [],
    enemyBullets: [],
    hazards: [],
    pickups: [],
    beams: [],
    blocks: f.blocks[roomId],
    nextId: 1,
    cleared: false,
    grace: 0,
    rng: (f.layout.seed ^ Math.imul(roomId + 1, 0x9e3779b9)) >>> 0,
    trapsOff: f.solved[roomId],
    phase: f.layout.phase,
    hpScale,
    ...(f.layout.descent ? { restScale: DESCENT_REST[f.layout.descent - 1] } : {}),
  };
  room.pickups = f.saved[roomId].map((p) => ({ ...p, id: room.nextId++ }));
  if (spec.kind === 'ambush') {
    room.ambush = f.solved[roomId] ? 'done' : 'waiting';
    room.cleared = true;
    room.sprint = f.solved[roomId];
    if (f.solved[roomId]) f.cleared[roomId] = true;
    f.visited[roomId] = true;
    return room;
  }
  if (!f.cleared[roomId]) {
    const wave2 = spec.spawns.filter((s) => s.wave === 2);
    for (const s of spec.spawns) {
      if (s.wave === 2) continue;
      if (isBoss(s.kind)) {
        const e = spawnEnemy(room, s.kind, s.x, s.y);
        // A rush's bosses grow tougher one after the other (room 1 is the first boss); on a floor each has the boss scale, and a descent's depth on top.
        e.hp = f.layout.rush
          ? Math.round((RUSH_BOSS_HP[roomId - 1] ?? e.hp) * RUSH_LEVELS[f.layout.level ?? 0].bossHp)
          : Math.round(ENEMY[s.kind].hp * bossScale);
        e.maxHp = e.hp;
      } else {
        spawnFromSpec(room, s);
      }
    }
    if (wave2.length > 0) room.pendingWave = wave2.map((s) => ({ ...s }));
  }
  room.cleared = room.enemies.length === 0 && !(room.pendingWave?.length);
  room.sprint = room.cleared;
  if (room.cleared) f.cleared[roomId] = true;
  else room.grace = ENTER_GRACE;
  f.visited[roomId] = true;
  return room;
}

export function stepFloor(f: FloorState, input: Input): void {
  const room = f.room;
  if (f.finished || room.player.hp <= 0) {
    room.tick++;
    return;
  }
  room.player.coins = f.coins;
  step(room, input, f.stats);
  // Dying ends the run on this tick: no pickup can bring the player back or finish the floor.
  if (room.player.hp <= 0) return;

  // Ambush room: stepping up to the centre chest locks the doors and launches two telegraphed waves.
  if (room.ambush === 'waiting' && Math.hypot(room.player.x - ROOM_W / 2, room.player.y - ROOM_H / 2) <= AMBUSH_TRIGGER_DIST) {
    const spec = f.layout.rooms[f.roomId];
    room.ambush = 'wave1';
    room.pendingWave = spec.ambushWaves?.[0]?.map((s) => ({ ...s })) ?? [];
    room.ambushNext = spec.ambushWaves?.[1]?.map((s) => ({ ...s })) ?? [];
    room.cleared = false;
    room.events?.push({ t: 'proc', name: 'EMBOSCADA!', x: ROOM_W / 2, y: ROOM_H / 2 });
  }
  // Ambush room completed: open the chest and shower coins, armor and a heart.
  if (room.ambush === 'done' && !f.solved[f.roomId]) {
    f.solved[f.roomId] = true;
    f.cleared[f.roomId] = true;
    room.sprint = true;
    room.trapsOff = true;
    room.enemyBullets = [];
    const drops: Omit<Pickup, 'id'>[] = [
      ...Array.from({ length: AMBUSH_COINS }, (_, i) => ({ kind: 'coin' as const, x: ROOM_W / 2 + (i - 1) * 14, y: ROOM_H / 2 + 18 })),
      { kind: 'armor', x: ROOM_W / 2 - 16, y: ROOM_H / 2 - 16 },
      { kind: 'heart', x: ROOM_W / 2 + 16, y: ROOM_H / 2 - 16 },
    ];
    for (const d of drops) room.pickups.push({ ...d, id: room.nextId++, until: room.tick + CHEST_REVEAL_TICKS });
    room.events?.push({ t: 'proc', name: 'Vitória!', x: ROOM_W / 2, y: ROOM_H / 2 });
  }

  if (room.cleared && !f.cleared[f.roomId] && room.ambush !== 'waiting') {
    f.cleared[f.roomId] = true;
    room.sprint = true;
    // Shots still in flight die with the room; a cleared normal room also powers down its combat traps.
    room.enemyBullets = [];
    if (f.layout.rooms[f.roomId].kind === 'normal') {
      room.trapsOff = true;
      f.solved[f.roomId] = true;
    }
    dropRewards(f);
    // Chá de Boldo: a cleared room heals half a heart.
    if (f.stats.tea > 0) room.player.hp = Math.min(f.stats.maxHp, room.player.hp + 1);
    // Colcha de Crochê: a blue half heart per cleared room. Pé de Feijão: damage that grows until the next hit.
    if (f.stats.clearShield > 0) room.player.armor = Math.min(ARMOR_MAX, (room.player.armor ?? 0) + 1);
    if (f.stats.growth > 0) room.player.growth = Math.min(GROWTH_MAX, (room.player.growth ?? 0) + 1);
  }
  pressButton(f);
  collectPickups(f);
  const canLeave = f.cleared[f.roomId] || room.ambush === 'waiting';
  if (f.finished || !canLeave) return;
  // In a boss rush there is no way back to the item room: the door stays shut until an item is taken.
  if (f.layout.rush && room.pickups.some((p) => p.kind === 'item')) return;
  const doors = f.layout.rooms[f.roomId].doors;
  for (const dir of DIRS) {
    const next = doors[dir];
    if (next !== undefined && atDoor(room.player, dir) && pushing(input, dir)) {
      enterRoom(f, next, OPPOSITE[dir]);
      return;
    }
  }
}

/** On the tick a room is first cleared: sometimes a heart; the boss leaves its item and the exit. */
function dropRewards(f: FloorState): void {
  const room = f.room;
  const kind = f.layout.rooms[f.roomId].kind;
  const drop = (p: Omit<Pickup, 'id'>) => room.pickups.push({ ...p, id: room.nextId++ });
  const luck = f.stats.luck * LUCK_STEP;
  if (kind === 'normal' && rand(room) < HEART_DROP_CHANCE + luck) drop({ kind: 'heart', ...freeSpot(room.blocks, ROOM_W / 2, ROOM_H / 2) });
  if (kind === 'normal' && rand(room) < COIN_CHANCE + luck) {
    drop({ kind: 'coin', ...freeSpot(room.blocks, ROOM_W / 2 - 20, ROOM_H / 2 + 12) });
    if (rand(room) < COIN_EXTRA_CHANCE + luck) drop({ kind: 'coin', ...freeSpot(room.blocks, ROOM_W / 2 + 20, ROOM_H / 2 + 12) });
  }
  if (kind === 'boss') {
    drop({ kind: 'item', item: f.layout.items[2], x: ROOM_W / 2, y: 60 });
    drop({ kind: 'exit', x: ROOM_W / 2, y: 96 });
  }
  if (kind === 'rush') {
    // A heart, one of two items (not after the last boss) and the ladder to the next room.
    const last = f.roomId === f.layout.rooms.length - 1;
    drop({ kind: 'heart', x: ROOM_W / 2, y: ROOM_H / 2 });
    if (!last) {
      const first = 2 + 2 * (f.roomId - 1);
      drop({ kind: 'item', item: f.layout.items[first], ...CHOICE_SPOTS[0], choice: f.roomId + 1 });
      drop({ kind: 'item', item: f.layout.items[first + 1], ...CHOICE_SPOTS[1], choice: f.roomId + 1 });
    }
    drop({ kind: 'exit', x: ROOM_W / 2, y: ROOM_H - 40 });
  }
}

/**
 * Floor button: switches rhythmic spikes, flame vents and dart traps off for good and clears darts
 * in flight. In a challenge room it also opens the chest with the floor's 4th item.
 */
function pressButton(f: FloorState): void {
  const room = f.room;
  if (f.solved[f.roomId]) return;
  const p = room.player;
  const col = Math.floor(p.x / TILE), row = Math.floor(p.y / TILE);
  if (!room.blocks.some((b) => b.kind === 'button' && b.col === col && b.row === row)) return;
  f.solved[f.roomId] = true;
  room.trapsOff = true;
  room.enemyBullets = room.enemyBullets.filter((b) => b.look !== 'dart');
  if (f.layout.rooms[f.roomId].kind !== 'challenge') {
    room.events?.push({ t: 'proc', name: 'Armadilhas Off!', x: p.x, y: p.y });
    return;
  }
  const chest = room.blocks.find((b) => b.kind === 'chest');
  const spot = chest ? freeSpot(room.blocks, chest.col * TILE + TILE / 2, chest.row * TILE + TILE / 2) : { x: p.x, y: p.y };
  room.pickups.push({ id: room.nextId++, kind: 'item', item: f.layout.items[3], ...spot, until: room.tick + CHEST_REVEAL_TICKS });
}

/**
 * Items always go into the build. Hearts are taken only when they heal; armor only below ARMOR_MAX.
 * The exit ends the floor.
 */
function collectPickups(f: FloorState): void {
  const p = f.room.player;
  // The exit stays shut while an item is still on the floor, so a stray step on the
  // ladder can never end the floor before the boss item is taken.
  const itemLeft = f.room.pickups.some((pick) => pick.kind === 'item');
  const takenChoices = new Set<number>();
  let advance = false;
  f.room.pickups = f.room.pickups.filter((pick) => {
    // A magnet pulls coins, free hearts and armor from further away; items still have to be walked up to.
    const reach = PICKUP_REACH + (pick.kind === 'coin' || pick.kind === 'armor' || (pick.kind === 'heart' && pick.price === undefined) ? f.stats.magnet * MAGNET_REACH : 0);
    if (Math.hypot(pick.x - p.x, pick.y - p.y) > reach || (pick.until ?? 0) > f.room.tick) return true;
    if (pick.kind === 'coin') {
      f.coins++;
      return false;
    }
    if (pick.kind === 'armor') {
      if ((p.armor ?? 0) >= ARMOR_MAX) return true;
      p.armor = Math.min(ARMOR_MAX, (p.armor ?? 0) + 2);
      return false;
    }
    // A priced pickup: coins must cover it; a heart container's price must leave at least one heart.
    // (A sacrifice is paid by the item itself: baseStats takes the container off once it is in the build.)
    if (pick.price !== undefined) {
      const price = pick.pay === 'coin' ? priceOf(f.stats, pick.price) : pick.price;
      if (pick.pay === 'heart' ? f.stats.maxHp - pick.price < 2 : f.coins < price) return true;
      if (pick.kind === 'heart' && p.hp >= f.stats.maxHp) return true;
      if (pick.pay === 'coin') f.coins -= price;
    }
    if (pick.kind === 'item' && pick.item) {
      const oldMax = f.stats.maxHp, oldArmor = f.stats.armor;
      f.items.push(pick.item);
      f.stats = computeStats(baseStats(f.layout, f.items, f.lost), f.items);
      p.hp = Math.min(f.stats.maxHp, p.hp + Math.max(0, f.stats.maxHp - oldMax));
      // Blue hearts the item brings come in full when it is taken.
      if (f.stats.armor > oldArmor) p.armor = Math.min(ARMOR_MAX, (p.armor ?? 0) + f.stats.armor - oldArmor);
      if (pick.choice !== undefined) takenChoices.add(pick.choice);
      return false;
    }
    if (pick.kind === 'heart') {
      if (p.hp >= f.stats.maxHp) return true;
      p.hp = Math.min(f.stats.maxHp, p.hp + HEART_HEAL);
      return false;
    }
    // In a boss rush the ladder leads to the next boss until the last one.
    if (!itemLeft) {
      if (f.layout.rush && f.roomId < f.layout.rooms.length - 1) advance = true;
      else {
        f.finished = true;
        f.finishedAt = f.room.tick;
      }
    }
    return true;
  });
  if (advance) {
    enterRoom(f, f.roomId + 1, null);
    f.room.player.x = ROOM_W / 2 - 60;
    f.room.player.y = ROOM_H / 2;
  }
  // The alternatives to a taken choice disappear with it.
  if (takenChoices.size > 0) f.room.pickups = f.room.pickups.filter((pick) => pick.choice === undefined || !takenChoices.has(pick.choice));
}

/** Moving toward the door's wall. NaN input compares false, so it never counts. */
function pushing(input: Input, dir: Dir): boolean {
  if (dir === 'up') return input.moveY < -PUSH_THRESHOLD;
  if (dir === 'down') return input.moveY > PUSH_THRESHOLD;
  if (dir === 'left') return input.moveX < -PUSH_THRESHOLD;
  return input.moveX > PUSH_THRESHOLD;
}

/** True when the player is pressed against a wall inside the door's opening. */
function atDoor(p: Player, dir: Dir): boolean {
  const min = TILE + PLAYER_RADIUS;
  if (dir === 'up') return Math.abs(p.x - ROOM_W / 2) <= DOOR_REACH && p.y <= min;
  if (dir === 'down') return Math.abs(p.x - ROOM_W / 2) <= DOOR_REACH && p.y >= ROOM_H - min;
  if (dir === 'left') return Math.abs(p.y - ROOM_H / 2) <= DOOR_REACH && p.x <= min;
  return Math.abs(p.y - ROOM_H / 2) <= DOOR_REACH && p.x >= ROOM_W - min;
}
