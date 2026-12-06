import { describe, it, expect } from 'vitest';
import { computeStats, floorItemPool, ITEMS, STAT_CAPS, DEFAULT_STATS, type ItemId, type NumericStat } from '../src/index';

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

describe('shot kind', () => {
  it('the newest shot item sets the shot kind', () => {
    expect(computeStats(DEFAULT_STATS, []).shot).toBe('bullet');
    expect(computeStats(DEFAULT_STATS, ['cafe']).shot).toBe('bullet');
    expect(computeStats(DEFAULT_STATS, ['laser', 'bomba']).shot).toBe('bomba');
    expect(computeStats(DEFAULT_STATS, ['bomba', 'cafe', 'laser']).shot).toBe('laser');
  });
  it('stat items keep stacking under a shot item', () => {
    const stats = computeStats(DEFAULT_STATS, ['laser', 'cafe', 'trevo']);
    expect(stats.shot).toBe('laser');
    expect(stats.fireDelay).toBe(10 + 4 - 2 + 3);
    expect(stats.shotCount).toBe(3);
  });
  it('the six shot items and their kinds', () => {
    const kinds = Object.fromEntries((['laser', 'raio', 'bomba', 'bumerangue', 'botijao', 'lencol'] as ItemId[]).map((id) => [id, ITEMS[id].shot]));
    expect(kinds).toEqual({ laser: 'laser', raio: 'raio', bomba: 'bomba', bumerangue: 'bumerangue', botijao: 'botijao', lencol: 'lencol' });
    expect(ITEMS.laser.name).toBe('Ponteiro Laser do Camelô');
    expect(ITEMS.bumerangue.name).toBe('Chinelo da Mãe');
  });
});

describe('ITEMS', () => {
  it('has thirty items, each changing at least one stat or the shot, with a name and a text', () => {
    const ids = Object.keys(ITEMS) as ItemId[];
    expect(ids).toHaveLength(30);
    for (const id of ids) {
      const item = ITEMS[id];
      expect(item.id).toBe(id);
      expect(item.name.length).toBeGreaterThan(2);
      expect(item.text.length).toBeGreaterThan(5);
      expect(computeStats(DEFAULT_STATS, [id])).not.toEqual(DEFAULT_STATS);
    }
  });
  it('has a cap for every stat that contains the default value', () => {
    for (const key of Object.keys(STAT_CAPS) as NumericStat[]) {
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
    laser: ['Ponteiro Laser do Camelô', 'Tiro vira um laser que atravessa tudo na linha'],
    raio: ['Pilha de Controle Remoto', 'Tiro vira um raio que se curva até o inimigo e pula entre alvos'],
    bomba: ['Bombinha de São João', 'Tiros explodem e quebram pedras e caixotes'],
    bumerangue: ['Chinelo da Mãe', 'O tiro vai e volta, acertando na ida e na volta'],
    botijao: ['Botijão de Gás', 'Segure a mira para carregar; solte para um jato que fica na tela e queima quem ficar nele'],
    lencol: ['Lençol de Fantasma', 'Tiros atravessam pedras, caixotes e pilares'],
    estilhaco: ['Estilhaço de Vidro', 'Cada tiro que acerta racha em dois estilhaços contra os monstros (com Chiclete ou Olho de Vidro, eles herdam o efeito); não faz efeito no duelo'],
    cebola: ['Casca de Cebola', 'Depois de levar dano, atira bem mais rápido por 5 segundos'],
    boldo: ['Chá de Boldo', 'Limpar uma sala cura meio coração'],
    coroa: ['Coroa de Lata', 'Um coração a mais, tiros mais fortes e mais longos'],
    estrela: ['Estrela Cadente', 'Um tiro a mais por vez e tiros 25% mais fortes'],
    relogio: ['Relógio Parado', 'Atira bem mais rápido e anda um pouco mais rápido'],

  };
  it('every item has its new name and text', () => {
    expect(Object.keys(ITEMS).sort()).toEqual(Object.keys(TABLE).sort());
    for (const [id, [name, text]] of Object.entries(TABLE)) {
      expect(ITEMS[id as keyof typeof ITEMS].name, id).toBe(name);
      expect(ITEMS[id as keyof typeof ITEMS].text, id).toBe(text);
    }
  });
});

describe('rare items', () => {
  it('every floor pool puts a rare item third (the boss reward) and eighth (the sacrifice room) and none in the other floor slots', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const pool = floorItemPool(seed);
      expect(ITEMS[pool[2]].rare, `seed ${seed}`).toBe(true);
      expect(ITEMS[pool[7]].rare, `seed ${seed} slot 7`).toBe(true);
      for (const slot of [0, 1, 3, 4, 5, 6]) expect(ITEMS[pool[slot]].rare ?? false, `seed ${seed} slot ${slot}`).toBe(false);
      expect(new Set(pool).size).toBe(pool.length);
    }
  });
});
