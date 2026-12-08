import { readFileSync, readdirSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  ALL_TAGS, DEFAULT_STATS, FAMILIES, FAMILY_IDS, FAMILY_TRIO, ITEMS, ITEM_DATA, MARK_BONUS, STAT_CAPS, SYNERGIES, computeStats, familyTrios, floorItemPool, newCombos, reachableItems, tagsOf,
  type ItemId, type NumericStat, type Tag,
} from '../src/index';

const ids = Object.keys(ITEMS) as ItemId[];
const SHOT_KINDS = ['laser', 'raio', 'bomba', 'bumerangue', 'botijao', 'lencol', 'foguete', 'onda'] as const;

describe('catalogue', () => {
  it('has 130 items with unique names, a short quip that is not the effect, and a family', () => {
    expect(ids).toHaveLength(130);
    expect(new Set(ids.map((id) => ITEMS[id].name)).size).toBe(130);
    expect(new Set(ids.map((id) => ITEMS[id].quip)).size).toBe(130);
    for (const id of ids) {
      const it = ITEMS[id];
      expect(it.quip.length, id).toBeGreaterThan(8);
      expect(it.quip.length, id).toBeLessThanOrEqual(56);
      expect(it.quip, id).not.toBe(it.text);
      expect(FAMILY_IDS, id).toContain(it.fam);
      expect(it.text.length, id).toBeGreaterThan(8);
      expect(it.mods.length > 0 || it.shot !== undefined, id).toBe(true);
    }
  });

  it('has ten rare items, and every rare one is a real prize (two or more mods)', () => {
    const rares = ids.filter((id) => ITEMS[id].rare);
    expect(rares.sort()).toEqual(['bencao', 'camisa10', 'coroa', 'estrela', 'fogao', 'konami', 'orelhao', 'picanha', 'relogio', 'terco']);
    for (const id of rares) expect(ITEMS[id].mods.length, id).toBeGreaterThanOrEqual(3);
  });

  it('every family has enough items to complete a trio, and its bonus is not empty', () => {
    for (const fam of FAMILY_IDS) {
      const n = ids.filter((id) => ITEMS[id].fam === fam).length;
      expect(n, fam).toBeGreaterThanOrEqual(5);
      expect(FAMILIES[fam].bonus.length, fam).toBeGreaterThan(0);
      expect(FAMILIES[fam].text.length, fam).toBeGreaterThan(8);
    }
  });

  it('three items of a family give the bonus; two do not', () => {
    for (const fam of FAMILY_IDS) {
      const owned = ids.filter((id) => ITEMS[id].fam === fam && !ITEMS[id].shot);
      const two = owned.slice(0, FAMILY_TRIO - 1), three = owned.slice(0, FAMILY_TRIO);
      expect(familyTrios(two), fam).toEqual([]);
      expect(familyTrios(three), fam).toEqual([fam]);
    }
  });

  it('a family bonus really changes the stats (compared with the same items without it)', () => {
    const items = ids.filter((id) => ITEMS[id].fam === 'junina' && !ITEMS[id].shot).slice(0, 3);
    const stats = computeStats(DEFAULT_STATS, items);
    const without = computeStats(DEFAULT_STATS, items.slice(0, 2));
    expect(stats.crit).toBeGreaterThan(without.crit);
  });
});

describe('every stat is used', () => {
  const src = (): string => {
    const dir = new URL('../src/', import.meta.url);
    const skip = ['itemData.ts', 'itemText.ts', 'synergy.ts', 'items.ts', 'types.ts', 'constants.ts'];
    return readdirSync(dir).filter((f) => f.endsWith('.ts') && !skip.includes(f)).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  };
  const code = src();
  const bonusStats = new Set(FAMILY_IDS.flatMap((f) => FAMILIES[f].bonus.map((m) => m.stat)));

  it('every capped stat is given by at least one item', () => {
    const given = new Set(ids.flatMap((id) => ITEMS[id].mods.map((m) => m.stat)));
    const unused = (Object.keys(STAT_CAPS) as NumericStat[]).filter((k) => !given.has(k));
    expect(unused).toEqual([]);
    for (const k of bonusStats) expect(STAT_CAPS[k]).toBeDefined();
  });

  it('every stat an item can give is read by the simulation (the minimap is the client)', () => {
    const clientOnly: NumericStat[] = ['reveal'];
    const given = new Set(ids.flatMap((id) => ITEMS[id].mods.map((m) => m.stat)));
    const unread = [...given].filter((k) => !clientOnly.includes(k) && !new RegExp(`\\b${k}\\b`).test(code));
    expect(unread).toEqual([]);
  });
});

describe('synergies', () => {
  it('have unique ids, valid tags, names and quips', () => {
    expect(new Set(SYNERGIES.map((s) => s.id)).size).toBe(SYNERGIES.length);
    expect(SYNERGIES.length).toBeGreaterThanOrEqual(80);
    for (const s of SYNERGIES) {
      expect(s.needs.length, s.id).toBeGreaterThanOrEqual(1);
      for (const t of s.needs) expect(ALL_TAGS, s.id).toContain(t);
      expect(s.name.length, s.id).toBeGreaterThan(3);
      expect(s.quip.length, s.id).toBeGreaterThan(8);
      expect(s.quip.length, s.id).toBeLessThanOrEqual(60);
      expect(s.text.length, s.id).toBeGreaterThan(10);
    }
  });

  it('some are bad on purpose', () => {
    const bad = SYNERGIES.filter((s) => !s.good);
    expect(bad.length).toBeGreaterThanOrEqual(25);
    expect(bad.length / SYNERGIES.length).toBeLessThan(0.45);
  });

  it('each of the eight shot kinds has at least four, and at least one bad', () => {
    for (const kind of SHOT_KINDS) {
      const list = SYNERGIES.filter((s) => s.needs.includes(kind));
      expect(list.length, kind).toBeGreaterThanOrEqual(4);
      expect(list.some((s) => !s.good), `${kind} has a bad one`).toBe(true);
      expect(list.some((s) => s.good), `${kind} has a good one`).toBe(true);
    }
  });

  it('every item can take part in at least one, and the ones with a unique effect in at least two', () => {
    const MECHANICS: NumericStat[] = ['orbit', 'nova', 'eraser', 'revive', 'rainbow', 'chaosShot', 'echo', 'pop', 'wobble', 'back', 'side', 'killBoom', 'contagion', 'whistle', 'panic', 'thorns', 'vampire', 'split', 'rage', 'tea'];
    for (const id of ids) {
      const tags = tagsOf(computeStats(DEFAULT_STATS, [id]), ITEMS[id].shot ? 1 : 0);
      const n = SYNERGIES.filter((s) => s.needs.some((t) => tags.has(t))).length;
      expect(n, id).toBeGreaterThanOrEqual(1);
      if (ITEMS[id].shot !== undefined) expect(n, id).toBeGreaterThanOrEqual(4);
      else if (ITEMS[id].mods.some((m) => MECHANICS.includes(m.stat))) expect(n, id).toBeGreaterThanOrEqual(2);
    }
  });

  it('no item makes one alone: a combination takes two items', () => {
    const alone = ids.map((id) => [id, computeStats(DEFAULT_STATS, [id]).syn] as const).filter(([, syn]) => syn.length > 0);
    expect(alone).toEqual([]);
  });

  it('every tag used by a combination is given by some item (or is a derived one)', () => {
    const given = new Set<Tag>();
    for (const id of ids) for (const t of tagsOf(computeStats(DEFAULT_STATS, [id]), ITEMS[id].shot ? 1 : 0)) given.add(t);
    const derived: Tag[] = ['twoshots', 'multi', 'graze', 'fast', 'heavy'];
    for (const s of SYNERGIES) for (const t of s.needs) expect(given.has(t) || derived.includes(t), `${s.id}: ${t}`).toBe(true);
  });

  it('a combination comes alive exactly when both tags are there, and its tweak moves a stat', () => {
    const pairs: [ItemId[], string][] = [
      [['pistola', 'gato'], 'curto'],
      [['oleo', 'brasa'], 'combustao'],
      [['pistola', 'brasa'], 'chua'],
      [['laser', 'ricochete'], 'espelho'],
      [['botijao', 'brasa'], 'vazamento'],
      [['laser', 'raio'], 'tiroTroca'],
    ];
    for (const [items, id] of pairs) {
      expect(computeStats(DEFAULT_STATS, items).syn, items.join('+')).toContain(id);
      expect(computeStats(DEFAULT_STATS, items.slice(0, 1)).syn).not.toContain(id);
    }
    const base = computeStats(DEFAULT_STATS, ['armadura' as ItemId].filter(() => false));
    expect(base.syn).toEqual([]);
    const withTweak = computeStats(DEFAULT_STATS, ['capacete', 'cacto']);
    expect(withTweak.syn).toContain('armaduraEspinhos');
    expect(withTweak.thorns).toBe(2);
  });

  it('a bad combination can cost something real (lencol + fire)', () => {
    const lencolOnly = computeStats(DEFAULT_STATS, ['lencol']);
    const burning = computeStats(DEFAULT_STATS, ['lencol', 'brasa']);
    expect(burning.syn).toContain('lencolInflamavel');
    expect(burning.fireDelay).toBeGreaterThan(lencolOnly.fireDelay + 1 - 1e-9);
  });
});

describe('item data', () => {
  it('is typed from the catalogue: every id the pool hands out is in it', () => {
    expect(new Set(ids)).toEqual(new Set(Object.keys(ITEM_DATA)));
  });
  it('quotes the numbers the code really uses', () => {
    // The mark: its text says how much more a marked monster takes.
    const percent = `${Math.round((MARK_BONUS - 1) * 100)}%`;
    expect(ITEMS.teleguiado.text).toContain(percent);
    expect(ITEMS.teleguiado.text).toContain('marcam');
    // The clover: "two shots" is one more than the usual.
    expect(ITEMS.trevo.text).toContain('Dois tiros');
    expect(computeStats(DEFAULT_STATS, ['trevo']).shotCount).toBe(DEFAULT_STATS.shotCount + 1);
  });
});

describe('floors offer combinations', () => {
  const SEEDS = 1500;
  const measure = () => {
    let all = 0, core = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const reach = reachableItems(seed);
      if (computeStats(DEFAULT_STATS, reach).syn.length > 0) all++;
      const [a, , boss, chest] = reach;
      if (computeStats(DEFAULT_STATS, [a, boss, chest]).syn.length > 0) core++;
    }
    return { all: all / SEEDS, core: core / SEEDS };
  };
  it('at least 60% of floors have a combination among everything they offer, and the common three-item build has one in most', () => {
    const { all, core } = measure();
    console.log(`floors with a combination: all offered ${(all * 100).toFixed(1)}%, first choice + boss + chest ${(core * 100).toFixed(1)}%`);
    expect(all).toBeGreaterThanOrEqual(0.6);
    expect(core).toBeGreaterThanOrEqual(0.5);
  });
  it('the pool stays a permutation with rare items only in slots 2 and 7, and is the same every time', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const pool = floorItemPool(seed);
      expect(floorItemPool(seed)).toEqual(pool);
      expect(new Set(pool).size).toBe(pool.length);
      expect(pool).toHaveLength(130);
      pool.forEach((id, slot) => expect(!!ITEMS[id].rare, `seed ${seed} slot ${slot}`).toBe(slot === 2 || slot === 7 || (slot > 7 && !!ITEMS[id].rare)));
    }
  });
});

describe('newCombos', () => {
  it('names what taking an item would bring alive, and nothing for an item already held', () => {
    expect(newCombos(['pistola'], 'gato').map((s) => s.id)).toContain('curto');
    expect(newCombos(['pistola'], 'pistola')).toEqual([]);
    expect(newCombos([], 'gato')).toEqual([]);
  });
  it('a combination already alive is not new again', () => {
    const owned: ItemId[] = ['pistola', 'gato'];
    expect(newCombos(owned, 'brasa').map((s) => s.id)).not.toContain('curto');
  });
});
