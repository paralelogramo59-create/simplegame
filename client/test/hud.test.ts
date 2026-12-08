import { describe, it, expect } from 'vitest';
import { DEFAULT_STATS, SHOP_ITEM_PRICE, computeStats, createFloor, enterRoom } from '@simplegame/shared';
import { HEART_STEP, heartStep, itemsLine, minimapAlpha, minimapCells, minimapLinks, priceShown } from '../src/hud';

describe('minimapCells', () => {
  it('shows the start room and its neighbours on a new floor', () => {
    const f = createFloor(5);
    const start = f.layout.rooms[f.layout.startId];
    const cells = minimapCells(f);
    const neighbours = Object.values(start.doors).map((id) => f.layout.rooms[id!]);
    expect(cells).toHaveLength(1 + neighbours.length);
    expect(cells).toContainEqual({ gx: start.gx, gy: start.gy, kind: 'start', current: true, visited: true });
    for (const n of neighbours) {
      expect(cells).toContainEqual({ gx: n.gx, gy: n.gy, kind: n.kind, current: false, visited: false });
    }
  });
  it('follows the player and keeps visited rooms', () => {
    const f = createFloor(5);
    const start = f.layout.rooms[f.layout.startId];
    const next = f.layout.rooms[Object.values(start.doors)[0]!];
    enterRoom(f, next.id, null);
    const cells = minimapCells(f);
    expect(cells.find((c) => c.current)).toMatchObject({ gx: next.gx, gy: next.gy, visited: true });
    expect(cells.find((c) => c.gx === start.gx && c.gy === start.gy)).toMatchObject({ visited: true, current: false });
  });
});

describe('minimapCells with a map item', () => {
  it('shows every room of the floor, unvisited ones too', () => {
    const f = createFloor(5);
    expect(minimapCells(f).length).toBeLessThan(f.layout.rooms.length);
    f.stats = computeStats(DEFAULT_STATS, ['mapa']);
    const cells = minimapCells(f);
    expect(cells).toHaveLength(f.layout.rooms.length);
    expect(cells.filter((c) => c.visited)).toHaveLength(1);
  });
});

describe('minimapLinks', () => {
  it('links shown rooms that share a door, once each', () => {
    const f = createFloor(5);
    const start = f.layout.rooms[f.layout.startId];
    const links = minimapLinks(f);
    const doorsRightDown = Object.keys(start.doors).filter((d) => d === 'right' || d === 'down');
    expect(links.filter((l) => l.gx === start.gx && l.gy === start.gy).map((l) => l.dir).sort()).toEqual(doorsRightDown.sort());
    expect(new Set(links.map((l) => `${l.gx},${l.gy},${l.dir}`)).size).toBe(links.length);
  });
  it('never links to a room that is not on the map', () => {
    const f = createFloor(5);
    const shown = new Set(minimapCells(f).map((c) => `${c.gx},${c.gy}`));
    for (const l of minimapLinks(f)) {
      expect(shown.has(`${l.gx},${l.gy}`)).toBe(true);
      expect(shown.has(l.dir === 'right' ? `${l.gx + 1},${l.gy}` : `${l.gx},${l.gy + 1}`)).toBe(true);
    }
  });
});

describe('minimapAlpha', () => {
  it('fades the minimap when something stands in the room corner under it', () => {
    expect(minimapAlpha([{ x: 120, y: 72 }])).toBe(0.85);
    expect(minimapAlpha([{ x: 120, y: 72 }, { x: 200, y: 40 }])).toBe(0.25);
    expect(minimapAlpha([{ x: 200, y: 90 }])).toBe(0.85);
  });
});

describe('itemsLine', () => {
  it('counts items and combinations, in the singular where there is one', () => {
    expect(itemsLine(0, 0)).toBe('0 itens');
    expect(itemsLine(1, 0)).toBe('1 item');
    expect(itemsLine(3, 1)).toBe('3 itens · 1 combinação');
    expect(itemsLine(7, 4)).toBe('7 itens · 4 combinações');
  });
});

describe('priceShown', () => {
  const cheap = { ...DEFAULT_STATS, discount: 1 };
  it('says nothing for something that is not for sale', () => {
    expect(priceShown(DEFAULT_STATS, {})).toBeUndefined();
  });
  it('shows the price the floor will really charge in coins, with the discount', () => {
    expect(priceShown(DEFAULT_STATS, { price: SHOP_ITEM_PRICE, pay: 'coin' })).toEqual({ amount: SHOP_ITEM_PRICE, pay: 'coin' });
    expect(priceShown(cheap, { price: SHOP_ITEM_PRICE, pay: 'coin' })).toEqual({ amount: SHOP_ITEM_PRICE - 1, pay: 'coin' });
    expect(priceShown(cheap, { price: SHOP_ITEM_PRICE })).toEqual({ amount: SHOP_ITEM_PRICE - 1, pay: 'coin' });
  });
  it('never takes a discount off a price paid in hearts', () => {
    expect(priceShown(cheap, { price: 2, pay: 'heart' })).toEqual({ amount: 2, pay: 'heart' });
  });
});

describe('heartStep', () => {
  it('keeps the usual gap for a short row and closes up for a long one', () => {
    for (const total of [1, 3, 6]) expect(heartStep(total)).toBe(HEART_STEP);
    expect(heartStep(7)).toBeLessThan(HEART_STEP);
    expect(heartStep(10)).toBeLessThan(heartStep(7));
  });
  it('fits the most hearts a build can carry (six red and four blue) in the room the score leaves', () => {
    const total = 10;
    expect((total - 1) * heartStep(total) + 12).toBeLessThanOrEqual(84);
  });
  it('never closes up so far that the hearts pile on each other', () => {
    expect(heartStep(40)).toBeGreaterThanOrEqual(6);
  });
});
