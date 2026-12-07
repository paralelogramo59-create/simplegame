import { describe, it, expect } from 'vitest';
import { createFloor, stepFloor, priceOf, SHOP_ITEM_PRICE, DEFAULT_STATS, PICKUP_REACH, MAGNET_REACH, type Input } from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };

describe('coins and luck (floor)', () => {
  it('a discount lowers prices, never under 1', () => {
    expect(priceOf({ ...DEFAULT_STATS, discount: 1 }, SHOP_ITEM_PRICE)).toBe(SHOP_ITEM_PRICE - 1);
    expect(priceOf({ ...DEFAULT_STATS, discount: 1 }, 1)).toBe(1);
    expect(priceOf(DEFAULT_STATS, SHOP_ITEM_PRICE)).toBe(SHOP_ITEM_PRICE);
  });
  it('a magnet reaches coins from further away, but not items', () => {
    const f = createFloor(5);
    f.stats = { ...DEFAULT_STATS, magnet: 1 };
    f.room.pickups = [
      { id: 1, kind: 'coin', x: f.room.player.x + PICKUP_REACH + MAGNET_REACH - 1, y: f.room.player.y },
      { id: 2, kind: 'item', item: 'cafe', x: f.room.player.x - PICKUP_REACH - 2, y: f.room.player.y },
    ];
    stepFloor(f, idle);
    expect(f.coins).toBe(1);
    expect(f.room.pickups.some((p) => p.kind === 'item')).toBe(true);
  });
});
