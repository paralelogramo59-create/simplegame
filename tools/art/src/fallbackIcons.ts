import { FAMILIES, ITEMS, type ItemId, type NumericStat } from '../../../shared/src/index.ts';
import { blank, type Rgba } from './png.ts';

/**
 * Stand-in item icons drawn in code (a 16x16 pixel badge, scaled x4 to 64x64), for the days the
 * image generator cannot be used. They are readable (one glyph per kind of effect, one colour per
 * family) but they are NOT the game's art: `npm run art -w tools/art -- fallbacks` lists the
 * items still wearing one, and nothing may be merged to main while it lists any.
 */

type C = readonly [number, number, number];
const DARK: C = [0x1b, 0x12, 0x26];
const WHITE: C = [0xf4, 0xf0, 0xe6];
const GOLD: C = [0xf2, 0xc1, 0x3a];
const hex = (n: number): C => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const shade = (c: C, k: number): C => [Math.min(255, Math.round(c[0] * k)), Math.min(255, Math.round(c[1] * k)), Math.min(255, Math.round(c[2] * k))];

const N = 16;
/** A 16x16 canvas that shapes are painted on, tested at pixel centres (no smoothing: it is pixel art). */
class Cv {
  px: (C | null)[] = Array.from({ length: N * N }, () => null);
  put(x: number, y: number, c: C): void {
    if (x >= 0 && y >= 0 && x < N && y < N) this.px[y * N + x] = c;
  }
  each(inside: (x: number, y: number) => boolean, c: C): void {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inside(x + 0.5, y + 0.5)) this.px[y * N + x] = c;
  }
  circle(cx: number, cy: number, r: number, c: C): void { this.each((x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r, c); }
  ring(cx: number, cy: number, r1: number, r2: number, c: C): void { this.each((x, y) => { const d = (x - cx) ** 2 + (y - cy) ** 2; return d <= r2 * r2 && d >= r1 * r1; }, c); }
  rect(x0: number, y0: number, w: number, h: number, c: C): void { this.each((x, y) => x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h, c); }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: C): void { this.each((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c); }
  poly(pts: [number, number][], c: C): void {
    this.each((x, y) => {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: C, w = 0.6): void {
    this.each((x, y) => {
      const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len2));
      return Math.hypot(x - (x0 + t * dx), y - (y0 + t * dy)) <= w;
    }, c);
  }
  star(cx: number, cy: number, outer: number, inner: number, points: number, c: C): void {
    const pts: [number, number][] = [];
    for (let i = 0; i < points * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / points, r = i % 2 === 0 ? outer : inner;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    this.poly(pts, c);
  }
  arc(cx: number, cy: number, r1: number, r2: number, from: number, to: number, c: C): void {
    this.each((x, y) => {
      const d = Math.hypot(x - cx, y - cy);
      if (d < r1 || d > r2) return false;
      const a = Math.atan2(y - cy, x - cx);
      return a >= from && a <= to;
    }, c);
  }
}

const FIRE: C = [0xf0, 0x7a, 0x22], FIRE2: C = [0xff, 0xd8, 0x5a];
const WATER: C = [0x3a, 0x8c, 0xf0], WATER2: C = [0xb8, 0xe0, 0xff];
const OIL: C = [0x3b, 0x2a, 0x1a], OIL2: C = [0x9a, 0x7a, 0x3a];
const POISON: C = [0x5a, 0xc2, 0x3a], POISON2: C = [0xc8, 0xff, 0x9a];
const ICE: C = [0x8a, 0xe0, 0xf4];
const SHOCK: C = [0xf4, 0xe0, 0x3a];
const RED: C = [0xe0, 0x3a, 0x4a];
const BLUE: C = [0x4a, 0x7a, 0xe0];
const GREY: C = [0xa8, 0xb0, 0xbc];
const PINK: C = [0xf0, 0x8a, 0xb8];

type Glyph = (g: Cv) => void;
const flame: Glyph = (g) => { g.poly([[8, 2], [11, 6], [12, 9], [11, 12], [8, 14], [5, 12], [4, 9], [6, 6]], FIRE); g.poly([[8, 8], [10, 10], [10, 12], [8, 13], [6, 12], [6, 10]], FIRE2); };
const drop = (c: C, hi: C): Glyph => (g) => { g.circle(8, 10, 3.9, c); g.poly([[8, 2], [11.6, 9], [4.4, 9]], c); g.put(6, 10, hi); g.put(6, 11, hi); };
const bolt: Glyph = (g) => g.poly([[10, 1], [4, 9], [7.5, 9], [6, 15], [12, 6], [8.5, 6], [11, 1]], SHOCK);
const snow: Glyph = (g) => { for (const [dx, dy] of [[0, 5.5], [4.7, 2.7], [4.7, -2.7]]) g.line(8 - dx, 8 - dy, 8 + dx, 8 + dy, ICE, 0.7); g.circle(8, 8, 1.5, WHITE); };
const heart = (c: C): Glyph => (g) => { g.circle(5.4, 6.2, 2.9, c); g.circle(10.6, 6.2, 2.9, c); g.poly([[2.6, 7.2], [13.4, 7.2], [8, 13.6]], c); g.put(4, 5, WHITE); };
const brokenHeart: Glyph = (g) => { heart(RED)(g); g.line(8, 4, 7, 7, DARK, 0.5); g.line(7, 7, 9, 9, DARK, 0.5); g.line(9, 9, 8, 12, DARK, 0.5); };
const shield = (c: C): Glyph => (g) => { g.poly([[3, 3], [13, 3], [13, 9], [8, 14], [3, 9]], c); g.rect(7, 4, 1, 7, WHITE); };
const star: Glyph = (g) => g.star(8, 8.4, 6.3, 2.7, 5, GOLD);
const eye: Glyph = (g) => { g.ellipse(8, 8, 6, 3.6, WHITE); g.circle(8, 8, 2.2, BLUE); g.circle(8, 8, 1, DARK); };
const coin: Glyph = (g) => { g.circle(8, 8, 5.6, GOLD); g.ring(8, 8, 3.3, 4.2, shade(GOLD, 0.7)); g.rect(7.4, 5.5, 1.2, 5, shade(GOLD, 0.7)); };
const clover: Glyph = (g) => { for (const [x, y] of [[5.5, 5.5], [10.5, 5.5], [5.5, 10.5], [10.5, 10.5]]) g.circle(x, y, 2.7, [0x3a, 0xb0, 0x4a]); g.line(8, 8, 10.5, 14, [0x2a, 0x80, 0x3a], 0.5); };
const chevrons: Glyph = (g) => { for (const x of [2.5, 7.5]) g.poly([[x, 3], [x + 3, 3], [x + 6, 8], [x + 3, 13], [x, 13], [x + 3, 8]], [0x6a, 0xe0, 0x6a]); };
const clock: Glyph = (g) => { g.circle(8, 8, 6, WHITE); g.ring(8, 8, 5, 6, DARK); g.line(8, 8, 8, 4, DARK, 0.5); g.line(8, 8, 11, 9.5, DARK, 0.5); };
const hourglass: Glyph = (g) => { g.poly([[4, 2], [12, 2], [8, 8]], WHITE); g.poly([[8, 8], [4, 14], [12, 14]], GOLD); g.rect(3.5, 1.5, 9, 1, DARK); g.rect(3.5, 14, 9, 1, DARK); };
const burst: Glyph = (g) => { g.star(8, 8, 7, 3.2, 8, RED); g.circle(8, 8, 2.4, FIRE2); };
const orbit: Glyph = (g) => { g.ring(8, 8, 4.4, 5.2, GREY); g.circle(8, 3, 1.9, FIRE2); g.circle(8, 13, 1.9, FIRE2); g.circle(8, 8, 1.7, WHITE); };
const arrows: Glyph = (g) => { g.line(2, 8, 14, 8, WHITE, 0.7); g.poly([[1.5, 8], [5, 4.5], [5, 11.5]], WHITE); g.poly([[14.5, 8], [11, 4.5], [11, 11.5]], WHITE); };
const arrowBack: Glyph = (g) => { g.line(14, 8, 3, 8, WHITE, 0.7); g.poly([[2, 8], [7, 3.5], [7, 12.5]], WHITE); };
const arrowSides: Glyph = (g) => { g.line(8, 2, 8, 14, WHITE, 0.7); g.poly([[8, 1.5], [4.5, 5.5], [11.5, 5.5]], WHITE); g.poly([[8, 14.5], [4.5, 10.5], [11.5, 10.5]], WHITE); };
const spikes: Glyph = (g) => { g.circle(8, 8, 3.4, GREY); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.line(8 + Math.cos(a) * 3, 8 + Math.sin(a) * 3, 8 + Math.cos(a) * 6.4, 8 + Math.sin(a) * 6.4, WHITE, 0.55); } };
const ghost: Glyph = (g) => { g.circle(8, 7, 4.6, WHITE); g.rect(3.4, 7, 9.2, 6, WHITE); g.poly([[3.4, 13], [5.5, 11], [7.4, 13], [9.5, 11], [12.6, 13]], WHITE); g.circle(6.2, 7, 0.9, DARK); g.circle(9.8, 7, 0.9, DARK); };
const rainbow: Glyph = (g) => { const cols: C[] = [RED, [0xf0, 0xc0, 0x3a], [0x4a, 0xc0, 0x5a], BLUE]; cols.forEach((c, i) => g.arc(8, 12, 7 - i * 1.4, 8.4 - i * 1.4, -Math.PI, 0, c)); };
const die: Glyph = (g) => { g.rect(3, 3, 10, 10, WHITE); for (const [x, y] of [[5.5, 5.5], [10.5, 5.5], [8, 8], [5.5, 10.5], [10.5, 10.5]]) g.circle(x, y, 0.95, DARK); };
const bullet: Glyph = (g) => { g.circle(10, 8, 3.6, GOLD); g.line(1.5, 8, 6, 8, WHITE, 0.5); g.line(2.5, 5.5, 6, 6, WHITE, 0.4); g.line(2.5, 10.5, 6, 10, WHITE, 0.4); };
const pierce: Glyph = (g) => { g.line(1, 8, 15, 8, GOLD, 0.7); g.poly([[15, 8], [11, 4.5], [11, 11.5]], GOLD); g.ring(8, 8, 2.8, 3.8, WHITE); };
const bounce: Glyph = (g) => { g.line(2, 3, 8, 13, WHITE, 0.6); g.line(8, 13, 14, 3, WHITE, 0.6); g.circle(8, 13, 1.5, GOLD); };
const fan: Glyph = (g) => { for (const a of [-0.5, 0, 0.5]) { g.circle(5 + Math.cos(a) * 7, 8 + Math.sin(a) * 7, 1.6, GOLD); } g.circle(4, 8, 1.8, WHITE); };
const bigShot: Glyph = (g) => { g.circle(8, 8, 5.4, GOLD); g.circle(6.4, 6.4, 1.6, WHITE); };
const wave: Glyph = (g) => { for (let x = 1; x < 15; x++) g.circle(x + 0.5, 8 + Math.sin(x * 0.9) * 3, 1, WHITE); };
const pop: Glyph = (g) => { g.circle(8, 8, 1.8, GOLD); for (const [x, y] of [[3.5, 3.5], [12.5, 3.5], [3.5, 12.5], [12.5, 12.5]]) g.circle(x, y, 1.7, FIRE2); };
const echo: Glyph = (g) => { g.circle(6, 8, 4.4, GOLD); g.ring(10, 8, 3.2, 4.4, WHITE); };
const range: Glyph = (g) => { g.line(2, 8, 14, 8, WHITE, 0.6); g.rect(1.5, 5.5, 1, 5, WHITE); g.rect(13.5, 5.5, 1, 5, WHITE); g.poly([[14.5, 8], [11, 5], [11, 11]], WHITE); };
const speedLines: Glyph = (g) => { for (const y of [4, 8, 12]) g.line(1, y, 11 - (y === 8 ? 0 : 3), y, WHITE, 0.55); g.circle(12.5, 8, 2.2, GOLD); };
const laser: Glyph = (g) => { g.line(1, 8, 15, 8, [0xff, 0x4a, 0x5a], 1.2); g.line(1, 8, 15, 8, WHITE, 0.45); };
const bomb: Glyph = (g) => { g.circle(7.5, 9.5, 4.8, [0x3a, 0x3a, 0x48]); g.line(10.5, 5.5, 12.5, 3, [0xc8, 0xa0, 0x6a], 0.5); g.star(13, 2.7, 1.8, 0.7, 4, FIRE2); g.put(5, 8, WHITE); };
const boomerang: Glyph = (g) => g.poly([[2, 3], [5, 3], [8, 9], [11, 3], [14, 3], [9.5, 13.5], [6.5, 13.5]], [0xd0, 0x9a, 0x4a]);
const tank: Glyph = (g) => { g.rect(4, 4, 8, 10, [0x4a, 0xb8, 0xd8]); g.circle(8, 4.5, 4, [0x4a, 0xb8, 0xd8]); g.rect(6.5, 1, 3, 2.4, GREY); g.rect(4, 8, 8, 1.2, WHITE); };
const rocket: Glyph = (g) => { g.poly([[8, 1], [11, 6], [11, 11], [5, 11], [5, 6]], WHITE); g.poly([[5, 9], [2.5, 13], [5, 12]], RED); g.poly([[11, 9], [13.5, 13], [11, 12]], RED); g.poly([[6.5, 11], [9.5, 11], [8, 15]], FIRE2); g.circle(8, 6.5, 1.5, BLUE); };
const sound: Glyph = (g) => { g.poly([[2, 6], [5, 6], [8, 3], [8, 13], [5, 10], [2, 10]], WHITE); g.arc(8, 8, 3.8, 4.8, -0.9, 0.9, GOLD); g.arc(8, 8, 6.4, 7.4, -0.9, 0.9, GOLD); };
const cross: Glyph = (g) => { g.circle(8, 8, 6, [0xf4, 0xe8, 0xb0]); g.rect(7, 3.5, 2, 9, GOLD); g.rect(3.5, 7, 9, 2, GOLD); };
const eraser: Glyph = (g) => { g.circle(8, 8, 6, WHITE); g.line(4.5, 4.5, 11.5, 11.5, RED, 0.8); g.line(11.5, 4.5, 4.5, 11.5, RED, 0.8); };
const megaphone: Glyph = (g) => { g.poly([[2, 6], [6, 6], [13, 2.5], [13, 13.5], [6, 10], [2, 10]], GREY); g.rect(5, 10, 2, 3.5, GREY); };
const growth: Glyph = (g) => { g.poly([[8, 1.5], [13, 8], [10, 8], [10, 14], [6, 14], [6, 8], [3, 8]], [0x6a, 0xe0, 0x6a]); };
const plus: Glyph = (g) => { g.rect(6.8, 2.5, 2.4, 11, WHITE); g.rect(2.5, 6.8, 11, 2.4, WHITE); };
const fang: Glyph = (g) => { g.poly([[3, 3], [7.5, 3], [5.3, 13]], WHITE); g.poly([[8.5, 3], [13, 3], [10.7, 13]], WHITE); g.rect(3, 2, 10, 1.4, RED); };
const rage: Glyph = (g) => { g.circle(8, 8, 6, RED); g.line(4, 5.5, 7, 7, DARK, 0.6); g.line(12, 5.5, 9, 7, DARK, 0.6); g.rect(5, 10.5, 6, 1.2, DARK); };
const cup: Glyph = (g) => { g.poly([[3.5, 4], [12.5, 4], [11, 13], [5, 13]], [0xd8, 0xc8, 0xa8]); g.rect(3.5, 4, 9, 1.2, WHITE); g.arc(12.6, 8, 1.6, 2.6, -1.6, 1.6, WHITE); };
const split: Glyph = (g) => { g.poly([[8, 1.5], [12, 6], [9, 7], [13, 13], [7, 9], [8.5, 8], [3, 12], [5, 6.5]], WHITE); };
const percent: Glyph = (g) => { g.circle(4.7, 4.7, 2, GOLD); g.circle(11.3, 11.3, 2, GOLD); g.line(12, 3.5, 4, 12.5, WHITE, 0.7); };
const magnet: Glyph = (g) => { g.arc(8, 8.5, 2.6, 5.4, -Math.PI, 0, RED); g.rect(2.6, 8.5, 2.8, 4.5, RED); g.rect(10.6, 8.5, 2.8, 4.5, RED); g.rect(2.6, 11.6, 2.8, 1.4, WHITE); g.rect(10.6, 11.6, 2.8, 1.4, WHITE); };
const pause: Glyph = (g) => { g.rect(4, 3, 2.6, 10, WHITE); g.rect(9.4, 3, 2.6, 10, WHITE); };
const bars: Glyph = (g) => { g.rect(3, 9, 2.4, 4, GOLD); g.rect(6.8, 6, 2.4, 7, GOLD); g.rect(10.6, 2.5, 2.4, 10.5, GOLD); };
const skullDrop: Glyph = (g) => { drop(POISON, POISON2)(g); g.circle(7, 10, 0.9, DARK); g.circle(9.4, 10, 0.9, DARK); };
const mark: Glyph = (g) => { g.ring(8, 8, 3.8, 5.2, RED); g.line(8, 1.5, 8, 5, RED, 0.6); g.line(8, 11, 8, 14.5, RED, 0.6); g.line(1.5, 8, 5, 8, RED, 0.6); g.line(11, 8, 14.5, 8, RED, 0.6); g.circle(8, 8, 1, RED); };
const fear: Glyph = (g) => { g.circle(8, 8, 6, [0x8a, 0x5a, 0xc8]); g.rect(7.1, 3.5, 1.8, 5.5, WHITE); g.circle(8, 11.5, 1.1, WHITE); };
const nova: Glyph = (g) => { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.circle(8 + Math.cos(a) * 5.6, 8 + Math.sin(a) * 5.6, 1.4, FIRE2); } g.circle(8, 8, 2, WHITE); };
const wobbleG: Glyph = (g) => { for (let x = 1; x < 15; x++) g.circle(x + 0.5, 8 + Math.sin(x * 0.8) * 3.2, 1, GOLD); };
const contagion: Glyph = (g) => { g.circle(5, 8, 3.4, POISON); g.circle(11, 8, 3.4, FIRE); g.line(7, 8, 9, 8, WHITE, 0.6); };
const dodge: Glyph = (g) => { g.poly([[1, 4], [6, 4], [9, 8], [6, 12], [1, 12], [4, 8]], [0x9a, 0xd8, 0xff]); g.poly([[7, 4], [12, 4], [15, 8], [12, 12], [7, 12], [10, 8]], WHITE); };
const sparkle: Glyph = (g) => { g.star(5, 5, 4, 1, 4, WHITE); g.star(11.5, 10.5, 3.2, 0.8, 4, GOLD); };
const hearthPlus = (g: Cv) => { heart(RED)(g); g.rect(10, 9, 4, 1.1, WHITE); g.rect(11.4, 7.7, 1.1, 4, WHITE); };

/** What each stat looks like, in the order the icon picks one (the first stat an item changes that is listed here). */
const STAT_GLYPH: [NumericStat, Glyph][] = [
  ['rainbow', rainbow], ['chaosShot', die], ['revive', cross], ['nova', nova], ['eraser', eraser], ['orbit', orbit], ['killBoom', burst],
  ['contagion', contagion], ['fire', flame], ['ice', snow], ['shock', bolt], ['poison', skullDrop], ['wet', drop(WATER, WATER2)],
  ['oil', drop(OIL, OIL2)], ['fear', fear], ['mark', mark], ['crit', star], ['echo', echo], ['pop', pop], ['wobble', wobbleG],
  ['back', arrowBack], ['side', arrowSides], ['thorns', spikes], ['armor', shield(BLUE)], ['dodge', dodge], ['iframes', sparkle],
  ['panic', chevrons], ['whistle', megaphone], ['slowBullets', hourglass], ['clearShield', shield(BLUE)], ['killHeal', hearthPlus],
  ['growth', growth], ['streak', bars], ['still', pause], ['lowHp', brokenHeart], ['fullHp', heart(RED)], ['coinDmg', coin],
  ['killCoin', coin], ['magnet', magnet], ['luck', clover], ['discount', percent], ['reveal', eye], ['grazeHeal', heart(PINK)],
  ['grazeDmg', sparkle], ['grazeShock', bolt], ['knock', arrows], ['chain', bolt], ['homing', eye], ['pierce', pierce], ['bounce', bounce],
  ['shotCount', fan], ['maxHp', heart(RED)], ['speed', chevrons], ['fireDelay', clock], ['damage', burst], ['range', range],
  ['shotSpeed', speedLines], ['shotSize', bigShot], ['spread', fan], ['shield', shield(GREY)], ['vampire', fang], ['split', split],
  ['rage', rage], ['tea', cup],
];
const SHOT_GLYPH: Record<string, Glyph> = {
  laser, raio: bolt, bomba: bomb, bumerangue: boomerang, botijao: tank, lencol: ghost, foguete: rocket, onda: sound,
};

/** The glyph an item wears: its shot kind's, else the first of its stat changes with a glyph of its own. */
export function glyphFor(id: ItemId): Glyph {
  const def = ITEMS[id];
  if (def.shot && SHOT_GLYPH[def.shot]) return SHOT_GLYPH[def.shot];
  for (const [stat, glyph] of STAT_GLYPH) if (def.mods.some((m) => m.stat === stat)) return glyph;
  return bullet;
}

/** One item icon: a family-coloured badge with the glyph on it, a dark outline (gold for rare ones), 64x64. */
export function fallbackIcon(id: ItemId): Rgba {
  const def = ITEMS[id];
  const fam = hex(FAMILIES[def.fam].color);
  const badge = new Cv();
  badge.rect(1, 1, 13, 13, shade(fam, 0.55));
  badge.rect(2, 2, 11, 11, shade(fam, 0.85));
  badge.rect(2, 2, 11, 1, shade(fam, 1.15));
  badge.rect(2, 2, 1, 11, shade(fam, 1.15));
  const glyph = new Cv();
  glyphFor(id)(glyph);
  // The glyph fills 16x16 and the badge is 14x14: shrink it into the badge by sampling.
  const small = new Cv();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = glyph.px[Math.min(N - 1, Math.floor(((y - 2) / 12) * N)) * N + Math.min(N - 1, Math.floor(((x - 2) / 12) * N))];
    if (c && x >= 2 && x <= 13 && y >= 2 && y <= 13) small.px[y * N + x] = c;
  }
  const out = new Cv();
  out.px = badge.px.map((c, i) => small.px[i] ?? c);
  // Outline.
  const edge = def.rare ? GOLD : DARK;
  const mark = out.px.map((c, i) => {
    if (c) return c;
    const x = i % N, y = Math.floor(i / N);
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < N && y + dy < N && out.px[(y + dy) * N + x + dx]);
    return near ? edge : null;
  });
  const img = blank(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const c = mark[Math.floor(y / 4) * N + Math.floor(x / 4)];
    if (!c) continue;
    const o = (y * 64 + x) * 4;
    img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }
  return img;
}
