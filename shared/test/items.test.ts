import { describe, it, expect } from 'vitest';
import { computeStats, floorItemPool, ITEMS, STAT_CAPS, DEFAULT_STATS, type ItemId, type Stats } from '../src/index';

describe('computeStats', () => {
  it('returns the base stats with no items', () => {
    expect(computeStats(DEFAULT_STATS, [])).toEqual(DEFAULT_STATS);
  });
  it('applies adds', () => {
    expect(computeStats(DEFAULT_STATS, ['bota']).speed).toBe(85);
  });
  it('applies items in pickup order', () => {
    expect(computeStats(DEFAULT_STATS, ['pimenta', 'bigorna']).damage).toBeCloseTo(2.4);
    expect(computeStats(DEFAULT_STATS, ['bigorna', 'pimenta']).damage).toBeCloseTo(2.1);
  });
  it('clamps to caps', () => {
    expect(computeStats(DEFAULT_STATS, ['cafe', 'cafe', 'cafe', 'cafe']).fireDelay).toBe(4);
    expect(computeStats(DEFAULT_STATS, ['agulha', 'agulha']).pierce).toBe(1);
  });
  it('keeps the base stats untouched', () => {
    computeStats(DEFAULT_STATS, ['bota', 'cafe']);
    expect(DEFAULT_STATS.speed).toBe(70);
    expect(DEFAULT_STATS.fireDelay).toBe(10);
  });
});

describe('ITEMS', () => {
  it('has eighteen items, each changing at least one stat, with a name and a text', () => {
    const ids = Object.keys(ITEMS) as ItemId[];
    expect(ids).toHaveLength(18);
    for (const id of ids) {
      const item = ITEMS[id];
      expect(item.id).toBe(id);
      expect(item.name.length).toBeGreaterThan(2);
      expect(item.text.length).toBeGreaterThan(5);
      expect(computeStats(DEFAULT_STATS, [id])).not.toEqual(DEFAULT_STATS);
    }
  });
  it('has a cap for every stat that contains the default value', () => {
    for (const key of Object.keys(DEFAULT_STATS) as (keyof Stats)[]) {
      const [min, max] = STAT_CAPS[key];
      expect(DEFAULT_STATS[key]).toBeGreaterThanOrEqual(min);
      expect(DEFAULT_STATS[key]).toBeLessThanOrEqual(max);
    }
  });
});

describe('floorItemPool', () => {
  it('is a seeded permutation of all ten items', () => {
    expect(floorItemPool(3)).toEqual(floorItemPool(3));
    expect([...floorItemPool(3)].sort()).toEqual(Object.keys(ITEMS).sort());
    expect(floorItemPool(3)).not.toEqual(floorItemPool(4));
  });
});

describe('items with personality (spec 2026-11-30)', () => {
  const TABLE: Record<string, [name: string, text: string]> = {
    cafe: ['Café Coado na Meia', 'Atira mais rápido'],
    bota: ['Chinelo Turbinado', 'Anda mais rápido'],
    luneta: ['Binóculo Fundo de Garrafa', 'Tiros vão mais longe'],
    pimenta: ['Molho de Pimenta Vencido', 'Tiros mais fortes'],
    coracao: ['Coração de Galinha', 'Mais um coração de vida'],
    estilingue: ['Bodoque', 'Tiros mais rápidos e longos'],
    trevo: ['Cacho de Uva Podre', 'Três tiros de uma vez, um pouco mais lento'],
    agulha: ['Dente de Leite', 'Tiros atravessam inimigos'],
    bigorna: ['Tijolo Baiano', 'Tiros muito fortes, mais lentos'],
    lupa: ['Bola de Gude Gigante', 'Tiros maiores e um pouco mais fortes'],
    ricochete: ['Chiclete Mascado', 'Tiros quicam uma vez nas paredes'],
    teleguiado: ['Olho de Vidro', 'Tiros fazem curva até o alvo mais perto'],
    escudo: ['Tampa de Panela', 'Bloqueia um golpe e recarrega em 8 segundos'],
    vampiro: ['Dentadura de Vampiro', 'A cada 3 acertos, recupera meio coração'],
    martelo: ['Marreta do Pedreiro', 'Muito mais dano, atira mais devagar'],
    arco: ['Espeto de Churrasco', 'Tiros muito rápidos e um pouco mais fortes, atira mais devagar'],
    pocaoAzul: ['Energético Genérico', 'Anda e atira mais rápido'],
    pocaoVerde: ['Marmita da Vó', 'Mais dois corações, anda mais devagar'],
  };
  it('every item has its new name and text', () => {
    expect(Object.keys(ITEMS).sort()).toEqual(Object.keys(TABLE).sort());
    for (const [id, [name, text]] of Object.entries(TABLE)) {
      expect(ITEMS[id as keyof typeof ITEMS].name, id).toBe(name);
      expect(ITEMS[id as keyof typeof ITEMS].text, id).toBe(text);
    }
  });
});
