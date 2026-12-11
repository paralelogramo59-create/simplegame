import { describe, it, expect } from 'vitest';
import {
  CHOICE_SPOTS, DOOR_FRONT, ROOM_COLS, ROOM_H, ROOM_ROWS, ROOM_W, SACRIFICE_SPOT, SHOP_SPOTS, TILE, createFloor, generateFloor,
  type Dir, type RoomKind,
} from '@simplegame/shared';
import { planRoom, type Prop, type RoomLook } from '../src/dressPlan';

const look = (kind: RoomKind, doors: Dir[] = ['up'], over: Partial<RoomLook> = {}): RoomLook => ({ kind, doors, blocks: [], seed: 5, roomId: 3, phase: 1, ...over });
const of = <T extends Prop['t']>(props: Prop[], t: T) => props.filter((p): p is Extract<Prop, { t: T }> => p.t === t);

describe('planRoom', () => {
  it('is the same for the same room every time, and different for another room', () => {
    expect(planRoom(look('normal'))).toEqual(planRoom(look('normal')));
    expect(planRoom(look('normal', ['up'], { roomId: 4 }))).not.toEqual(planRoom(look('normal')));
  });

  it('tints every tile with a valid colour and leaves the walls white', () => {
    const { tint } = planRoom(look('normal'));
    expect(tint).toHaveLength(ROOM_ROWS);
    for (const [r, row] of tint.entries()) {
      expect(row).toHaveLength(ROOM_COLS);
      for (const [c, color] of row.entries()) {
        expect(color).toBeGreaterThanOrEqual(0);
        expect(color).toBeLessThanOrEqual(0xffffff);
        const wall = r === 0 || r === ROOM_ROWS - 1 || c === 0 || c === ROOM_COLS - 1;
        if (wall) expect(color).toBe(0xffffff);
        else expect(color >> 16).toBeGreaterThan(0xb0);
      }
    }
  });

  it('puts two torches on the wall of an ordinary room, apart from each other and from the door', () => {
    for (let roomId = 0; roomId < 60; roomId++) {
      const torches = of(planRoom(look('normal', ['up', 'left'], { roomId })).props, 'torch');
      expect(torches).toHaveLength(2);
      expect(Math.abs(torches[0].x - torches[1].x)).toBeGreaterThanOrEqual(3 * TILE);
      for (const t of torches) expect(Math.abs(t.x - (7 * TILE + TILE / 2))).toBeGreaterThanOrEqual(2 * TILE);
    }
  });

  it('hangs torches and banners clear of the hearts and the coin pill in the corners', () => {
    for (const kind of ['start', 'normal', 'item', 'boss', 'challenge', 'rush', 'shop', 'sacrifice', 'ambush'] as const) {
      for (let roomId = 0; roomId < 20; roomId++) {
        for (const p of planRoom(look(kind, ['up', 'right'], { roomId })).props) {
          if (p.t === 'torch' || p.t === 'banner') {
            expect(p.x, `${kind} ${p.t}`).toBeGreaterThanOrEqual(3 * TILE);
            expect(p.x, `${kind} ${p.t}`).toBeLessThan(12 * TILE);
          }
        }
      }
    }
  });

  it('keeps decals on empty floor, off the obstacles and away from the doors, inside the room', () => {
    const blocks = [{ col: 4, row: 3, kind: 'rock' as const }, { col: 9, row: 5, kind: 'crate' as const, hp: 2 }];
    for (let roomId = 0; roomId < 80; roomId++) {
      const doors: Dir[] = ['up', 'right'];
      const { props } = planRoom(look('normal', doors, { roomId, blocks }));
      const decals = of(props, 'decal');
      expect(decals.length).toBeGreaterThanOrEqual(4);
      for (const d of decals) {
        const col = Math.floor(d.x / TILE), row = Math.floor(d.y / TILE);
        expect(col).toBeGreaterThanOrEqual(1);
        expect(col).toBeLessThanOrEqual(ROOM_COLS - 2);
        expect(row).toBeGreaterThanOrEqual(1);
        expect(row).toBeLessThanOrEqual(ROOM_ROWS - 2);
        expect(blocks.some((b) => b.col === col && b.row === row), `decal on a block in room ${roomId}`).toBe(false);
        for (const dir of doors) expect(col === DOOR_FRONT[dir].col && row === DOOR_FRONT[dir].row).toBe(false);
      }
      expect(new Set(decals.map((d) => `${Math.floor(d.x / TILE)},${Math.floor(d.y / TILE)}`)).size).toBe(decals.length);
    }
  });

  it('keeps everything inside the room', () => {
    for (const kind of ['start', 'normal', 'item', 'boss', 'challenge', 'rush', 'shop', 'sacrifice', 'ambush'] as const) {
      for (const p of planRoom(look(kind, ['up', 'down', 'left', 'right'])).props) {
        if (p.t === 'rug' || p.t === 'counter') {
          expect(p.x, kind).toBeGreaterThanOrEqual(TILE);
          expect(p.y, kind).toBeGreaterThanOrEqual(TILE);
          expect(p.x + p.w, kind).toBeLessThanOrEqual(ROOM_W - TILE);
          expect(p.y + p.h, kind).toBeLessThanOrEqual(ROOM_H - TILE);
        } else if (p.t === 'ring') {
          expect(p.x - p.r).toBeGreaterThanOrEqual(TILE);
          expect(p.x + p.r).toBeLessThanOrEqual(ROOM_W - TILE);
          expect(p.y - p.r).toBeGreaterThanOrEqual(TILE);
          expect(p.y + p.r).toBeLessThanOrEqual(ROOM_H - TILE);
        } else if (p.t !== 'torch' && p.t !== 'banner' && p.t !== 'awning') {
          expect(p.x, `${kind} ${p.t}`).toBeGreaterThan(TILE);
          expect(p.x, `${kind} ${p.t}`).toBeLessThan(ROOM_W - TILE);
          expect(p.y, `${kind} ${p.t}`).toBeGreaterThan(TILE);
          expect(p.y, `${kind} ${p.t}`).toBeLessThan(ROOM_H - TILE);
        }
      }
    }
  });

  describe('the treasure room', () => {
    it('lays a rug under both choices', () => {
      const [rug] = of(planRoom(look('item')).props, 'rug');
      expect(rug.style).toBe('treasure');
      for (const spot of CHOICE_SPOTS) {
        expect(spot.x).toBeGreaterThan(rug.x);
        expect(spot.x).toBeLessThan(rug.x + rug.w);
        expect(spot.y).toBeGreaterThan(rug.y);
        expect(spot.y).toBeLessThan(rug.y + rug.h);
      }
    });
  });

  describe('the shop', () => {
    const plan = planRoom(look('shop', ['left']));
    it('has the counter under both items, a keeper behind it and a rug under the heart', () => {
      const [counter] = of(plan.props, 'counter');
      for (const spot of SHOP_SPOTS.items) {
        expect(spot.x).toBeGreaterThan(counter.x);
        expect(spot.x).toBeLessThan(counter.x + counter.w);
        expect(spot.y).toBeGreaterThan(counter.y);
        expect(spot.y).toBeLessThan(counter.y + counter.h);
      }
      const [keeper] = of(plan.props, 'keeper');
      expect(keeper.y).toBeLessThanOrEqual(counter.y);
      const [rug] = of(plan.props, 'rug');
      expect(SHOP_SPOTS.heart.x).toBeGreaterThan(rug.x);
      expect(SHOP_SPOTS.heart.x).toBeLessThan(rug.x + rug.w);
      expect(SHOP_SPOTS.heart.y).toBeGreaterThan(rug.y);
      expect(SHOP_SPOTS.heart.y).toBeLessThan(rug.y + rug.h);
      expect(of(plan.props, 'awning')).toHaveLength(1);
    });
  });

  describe('the sacrifice room', () => {
    const plan = planRoom(look('sacrifice', ['right']));
    it('draws the circle round the altar, the altar under the item, eight candles on the circle and a devil clerk', () => {
      const [ring] = of(plan.props, 'ring');
      const [altar] = of(plan.props, 'altar');
      expect(ring.star).toBe(true);
      expect(altar.x).toBe(SACRIFICE_SPOT.x);
      expect(altar.y).toBeGreaterThan(SACRIFICE_SPOT.y);
      expect(Math.hypot(altar.x - ring.x, altar.y - ring.y)).toBeLessThan(1);
      const candles = of(plan.props, 'candle');
      expect(candles).toHaveLength(8);
      for (const c of candles) expect(Math.abs(Math.hypot(c.x - ring.x, c.y - ring.y) - (ring.r + 6))).toBeLessThanOrEqual(1.5);
      expect(of(plan.props, 'imp')).toHaveLength(1);
    });
  });

  describe('the boss room', () => {
    it('rolls a runner from the door to the middle of the room, with an arena ring and four fire bowls', () => {
      for (const [dir, test] of [
        ['up', (r: { x: number; y: number; w: number; h: number }) => r.y === TILE && r.y + r.h === ROOM_H / 2],
        ['down', (r: { x: number; y: number; w: number; h: number }) => r.y === ROOM_H / 2 && r.y + r.h === ROOM_H - TILE],
        ['left', (r: { x: number; y: number; w: number; h: number }) => r.x === TILE && r.x + r.w === ROOM_W / 2],
        ['right', (r: { x: number; y: number; w: number; h: number }) => r.x === ROOM_W / 2 && r.x + r.w === ROOM_W - TILE],
      ] as const) {
        const plan = planRoom(look('boss', [dir]));
        const [runner] = of(plan.props, 'rug');
        expect(runner.style).toBe('boss');
        expect(test(runner), dir).toBe(true);
        expect(of(plan.props, 'ring')).toHaveLength(1);
        expect(of(plan.props, 'torch').filter((t) => t.big)).toHaveLength(4);
        expect(of(plan.props, 'banner')).toHaveLength(2);
      }
    });
  });

  describe('real floors', () => {
    it('dresses every room of many floors without a decal on an obstacle', () => {
      for (let seed = 1; seed <= 25; seed++) {
        for (const phase of [1, 2, 3, 4] as const) {
          const layout = generateFloor(seed, phase);
          for (const room of layout.rooms) {
            const plan = planRoom({ kind: room.kind, doors: Object.keys(room.doors) as Dir[], blocks: room.blocks, seed, roomId: room.id, phase });
            for (const d of of(plan.props, 'decal').filter((p) => p.kind !== 'coins')) {
              expect(room.blocks.some((b) => b.col === Math.floor(d.x / TILE) && b.row === Math.floor(d.y / TILE))).toBe(false);
            }
          }
        }
      }
    });
    it('knows where the floor puts its pickups', () => {
      let seen = 0;
      for (let seed = 1; seed <= 40 && seen < 3; seed++) {
        const f = createFloor(seed, 1);
        const { shopId, sacrificeId, itemRoomId } = f.layout;
        const at = (id: number) => f.saved[id].map((p) => ({ x: p.x, y: p.y }));
        expect(at(itemRoomId)).toEqual([...CHOICE_SPOTS]);
        if (shopId !== undefined) { expect(at(shopId)).toEqual([...SHOP_SPOTS.items, SHOP_SPOTS.heart]); seen++; }
        if (sacrificeId !== undefined) { expect(at(sacrificeId)).toEqual([{ ...SACRIFICE_SPOT }]); seen++; }
      }
      expect(seen).toBeGreaterThan(0);
    });
  });
});
