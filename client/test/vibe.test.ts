import { describe, it, expect } from 'vitest';
import { buzz, vibrationFor } from '../src/vibe';

describe('vibrationFor', () => {
  it('a short buzz when hurt, a longer one on a knockout', () => {
    expect(vibrationFor('hurt', false)).toBe(40);
    expect(vibrationFor('knockout', false)).toEqual([120, 60, 200]);
  });
  it('nothing with Som off', () => {
    expect(vibrationFor('hurt', true)).toBeNull();
    expect(vibrationFor('knockout', true)).toBeNull();
  });
});

describe('buzz', () => {
  it('vibrates where the phone can', () => {
    const calls: unknown[] = [];
    buzz('hurt', { vibrate: (p: number | number[]) => { calls.push(p); return true; } });
    expect(calls).toEqual([40]);
  });
  it('does nothing where it cannot (iPhone, desktop) or where the browser refuses', () => {
    expect(() => buzz('knockout', {})).not.toThrow();
    expect(() => buzz('knockout', { vibrate: () => { throw new Error('blocked'); } })).not.toThrow();
  });
});
