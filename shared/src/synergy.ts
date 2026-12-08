import type { FamilyId, ItemMod } from './itemData';
import type { NumericStat, Stats } from './types';

/** Owning this many items of one family sets off the family bonus. */
export const FAMILY_TRIO = 3;

export interface Family {
  name: string;
  /** The colour of its chip and its item badges (0xRRGGBB). */
  color: number;
  /** What the player reads when the trio is complete. */
  quip: string;
  text: string;
  bonus: ItemMod[];
}

const add = (stat: NumericStat, value: number): ItemMod => ({ stat, op: 'add', value });

export const FAMILIES: Record<FamilyId, Family> = {
  mae: { name: 'Casa da Mãe', color: 0xc2556f, quip: 'Tá em casa? Então tá protegido.', text: 'Mais um coração e um coração azul', bonus: [add('maxHp', 2), add('armor', 2)] },
  churrasco: { name: 'Churrasco de Domingo', color: 0xc2452b, quip: 'Faltou só a cerveja gelada.', text: 'Tiros queimam mais e batem mais forte', bonus: [add('fire', 1), add('damage', 0.3)] },
  junina: { name: 'Arraiá', color: 0xe0932b, quip: 'Olha a chuva! É mentira!', text: '15% de chance de crítico', bonus: [add('crit', 0.15)] },
  rua: { name: 'Pega-Pega', color: 0x2f9aa6, quip: 'Quem for pego é o monstro.', text: 'Anda mais rápido e demora mais para ser machucado de novo', bonus: [add('speed', 15), add('iframes', 6)] },
  camelo: { name: 'Camelô', color: 0x8d52b8, quip: 'Tudo a 10 reais. Tudo.', text: 'Loja mais barata e mais sorte', bonus: [add('discount', 1), add('luck', 1)] },
  obra: { name: 'Obra Embargada', color: 0xc4ad2a, quip: 'Ninguém mandou entrar sem capacete.', text: 'Monstros que encostam se machucam e tiros empurram mais', bonus: [add('thorns', 1), add('knock', 1)] },
  boteco: { name: 'Mesa de Boteco', color: 0x3f9a52, quip: 'A saideira da saideira.', text: 'Mais sorte e um pouco de crítico', bonus: [add('luck', 2), add('crit', 0.05)] },
  futebol: { name: 'Time Entrosado', color: 0x49b85a, quip: 'Passa a bola! PASSA A BOLA!', text: 'Sequência de abates rende mais e anda mais rápido', bonus: [add('streak', 1), add('speed', 10)] },
  retro: { name: 'Replay', color: 0x4a72d6, quip: 'De novo! De novo! De novo!', text: 'Cada tiro se repete logo depois, um pouco mais fraco', bonus: [add('echo', 1)] },
  folclore: { name: 'Lenda Urbana', color: 0x6f8a3a, quip: 'Meu primo viu. Juro.', text: 'Monstros fogem e levam mais dano', bonus: [add('fear', 1), add('mark', 1)] },
  fe: { name: 'Fé Cega', color: 0xd4b868, quip: 'Fé move montanha. E dá segunda chance.', text: 'Volta uma vez da morte', bonus: [add('revive', 1)] },
  praia: { name: 'Maré Cheia', color: 0x45b5d8, quip: 'Pé na areia, cabeça no gelo.', text: 'Tiros molham e esfriam', bonus: [add('wet', 1), add('ice', 1)] },
  escola: { name: 'Aluno Nota 10', color: 0x7f93b8, quip: 'Passou de ano raspando.', text: 'Mais crítico e o monstro leva mais dano', bonus: [add('crit', 0.1), add('mark', 1)] },
};

export const FAMILY_IDS = Object.keys(FAMILIES) as FamilyId[];

/** How many items of each family a build holds. */
export function familyCounts(fams: FamilyId[]): Partial<Record<FamilyId, number>> {
  const out: Partial<Record<FamilyId, number>> = {};
  for (const f of fams) out[f] = (out[f] ?? 0) + 1;
  return out;
}

/** What a build is made of, as far as combinations are concerned. Most tags are the stat of the same name being above zero. */
const STAT_TAGS = [
  'back', 'side', 'echo', 'pop', 'wobble', 'crit', 'pierce', 'bounce', 'homing', 'shield', 'vampire', 'split', 'rage', 'tea',
  'knock', 'orbit', 'chain', 'fire', 'poison', 'ice', 'shock', 'wet', 'oil', 'fear', 'mark',
  'armor', 'dodge', 'iframes', 'thorns', 'revive', 'nova', 'eraser', 'panic', 'whistle', 'slowBullets',
  'lowHp', 'fullHp', 'still', 'streak', 'killHeal', 'killBoom', 'contagion', 'clearShield', 'growth',
  'coinDmg', 'magnet', 'luck', 'discount', 'reveal', 'killCoin', 'grazeHeal', 'grazeDmg', 'grazeShock', 'rainbow', 'chaosShot',
] as const satisfies readonly NumericStat[];
const SHOT_TAGS = ['laser', 'raio', 'bomba', 'bumerangue', 'botijao', 'lencol', 'foguete', 'onda'] as const;
/**
 * multi: more than one bullet per shot. graze: any close-call effect. fast, heavy, far: quick, strong or long-reaching shots.
 * quick: walks fast. tanky: four hearts or more.
 * beam: laser, bolt or gas. blastshot: a shot that goes off on impact. blast: that, a sound wave or exploding kills.
 * twoshots: two shot items (only the newest counts).
 */
const DERIVED_TAGS = ['multi', 'graze', 'fast', 'quick', 'tanky', 'far', 'heavy', 'beam', 'blastshot', 'blast', 'twoshots'] as const;

export type Tag = (typeof STAT_TAGS)[number] | (typeof SHOT_TAGS)[number] | (typeof DERIVED_TAGS)[number];
export const ALL_TAGS: readonly Tag[] = [...STAT_TAGS, ...SHOT_TAGS, ...DERIVED_TAGS];

/** The tags a build has. `shotItems` is how many shot items it holds. */
export function tagsOf(stats: Stats, shotItems: number): Set<Tag> {
  const tags = new Set<Tag>();
  for (const t of STAT_TAGS) if (stats[t] > 0) tags.add(t);
  if (stats.shot !== 'bullet') tags.add(stats.shot);
  if (stats.shotCount >= 2) tags.add('multi');
  if (stats.grazeHeal > 0 || stats.grazeDmg > 0 || stats.grazeShock > 0) tags.add('graze');
  if (stats.fireDelay <= 8) tags.add('fast');
  if (stats.speed >= 85) tags.add('quick');
  if (stats.maxHp >= 8) tags.add('tanky');
  if (stats.range >= 170) tags.add('far');
  if (stats.damage >= 2.2) tags.add('heavy');
  if (stats.shot === 'laser' || stats.shot === 'raio' || stats.shot === 'botijao') tags.add('beam');
  if (stats.shot === 'bomba' || stats.shot === 'foguete') tags.add('blastshot');
  if (tags.has('blastshot') || stats.shot === 'onda' || stats.killBoom > 0) tags.add('blast');
  if (shotItems >= 2) tags.add('twoshots');
  return tags;
}

export interface Synergy {
  id: string;
  name: string;
  /** What the player reads when it comes alive. */
  quip: string;
  /** False when the combination works against the build. */
  good: boolean;
  /** Every tag must be present. */
  needs: readonly Tag[];
  /** What really happens (the Mochila shows it). */
  text: string;
  /** A change to the build's stats while the combination is alive. */
  apply?: (stats: Stats) => void;
}

const plus = (stat: NumericStat, value: number) => (s: Stats) => { s[stat] += value; };
const times = (stat: NumericStat, value: number) => (s: Stats) => { s[stat] *= value; };
const syn = (id: string, name: string, good: boolean, needs: readonly Tag[], quip: string, text: string, apply?: (stats: Stats) => void): Synergy => ({
  id, name, good, needs, quip, text, ...(apply ? { apply } : {}),
});
const up = true, down = false;

export const SYNERGIES: Synergy[] = [
  // ── Elements meeting each other (the reactions themselves live in combat.ts) ──
  syn('curto', 'Curto-Circuito', up, ['wet', 'shock'], 'Molhou, eletrocutou, resolveu.', 'Monstro molhado que leva choque: o golpe vale 80% a mais e ele trava por um instante'),
  syn('congelou', 'Congelou Geral', up, ['wet', 'ice'], 'Água e frio: picolé de monstro.', 'Monstro molhado que leva gelo: congela na hora'),
  syn('combustao', 'Combustão', up, ['oil', 'fire'], 'Óleo e fogo: churrasco de monstro.', 'Monstro oleoso que leva fogo: o golpe vale 30% a mais e a queimadura dura o dobro'),
  syn('faisca', 'Faísca', up, ['oil', 'shock'], 'Um estalinho e pronto: pegou fogo.', 'Monstro oleoso que leva choque: pega fogo'),
  syn('fumacaToxica', 'Fumaça Tóxica', up, ['fire', 'poison'], 'Cheiro de problema, gosto de pior.', 'Fogo e veneno juntos: meio ponto de dano a mais e o monstro se assusta'),
  syn('chua', 'Chuá', down, ['wet', 'fire'], 'A água apagou o fogo. Parabéns.', 'Molhar e queimar juntos: o fogo se apaga a cada golpe'),
  syn('aguaOleo', 'Água e Óleo', down, ['oil', 'wet'], 'Não se misturam. Nem se ajudam.', 'Molhar e deixar oleoso juntos: um cancela o outro'),
  syn('choqueTermico', 'Choque Térmico', down, ['fire', 'ice'], 'Quente e frio: o monstro só se confunde.', 'Fogo e gelo juntos: um cancela o outro'),
  syn('estilhacou', 'Estilhaçou', up, ['ice', 'blast'], 'Congelou e explodiu: cacos pra todo lado.', 'Monstro congelado que leva explosão ou onda: dano 60% maior'),
  syn('quebraGelo', 'Quebra-Gelo', up, ['ice', 'heavy'], 'Gelo é frágil. Principalmente com marreta.', 'Monstro congelado que leva golpe forte (2,2 ou mais): dano 60% maior'),
  syn('naMosca', 'Na Mosca', up, ['mark', 'crit'], 'Marcou, mirou, acertou.', 'Monstro marcado que leva crítico: dano 30% maior ainda'),
  syn('juizDeBomba', 'Juiz de Bomba', up, ['whistle', 'blast'], 'Apitou, congelou, explodiu.', 'O apito congela os monstros e a explosão os estilhaça'),
  syn('fogoDePalha', 'Fogo de Palha', up, ['fire', 'contagion'], 'Passa de um pro outro. Rápido.', 'Monstro que morre queimando passa o fogo pros vizinhos'),
  syn('epidemia', 'Epidemia', up, ['poison', 'contagion'], 'Todo mundo tossindo junto.', 'Monstro que morre envenenado passa o veneno pros vizinhos'),
  syn('bobina', 'Bobina', up, ['shock', 'orbit'], 'Girando e eletrocutando. Cuidado.', 'Os corpos que giram em volta dão choque'),
  syn('nuvemDePeste', 'Nuvem de Peste', up, ['poison', 'orbit'], 'Zumbido, cheiro e doença.', 'Os corpos que giram em volta envenenam'),
  syn('cascata', 'Cascata de Choques', up, ['shock', 'chain'], 'Pulou de um pro outro, pulou pro outro.', 'Os choques e raios pulam mais vezes'),
  syn('arcoIrisMolhado', 'Arco-Íris na Chuva', up, ['rainbow', 'wet'], 'Choveu com sol. Deu bom.', 'Os tiros de gelo congelam e os de choque dão curto-circuito nos monstros molhados'),
  syn('arcoIrisOleoso', 'Arco-Íris Oleoso', up, ['rainbow', 'oil'], 'Colorido e inflamável.', 'Os tiros de fogo dão combustão e os de choque botam fogo nos monstros oleosos'),
  syn('caosCritico', 'Crítico ou Falha', up, ['chaosShot', 'crit'], 'Rolou vinte? Rolou um? Sorte do mestre.', 'Cada tiro tem seu truque e seu crítico próprios'),

  // ── Defence and conditions ──
  syn('armaduraEspinhos', 'Armadura de Espinhos', up, ['armor', 'thorns'], 'Quem encosta, se fura.', 'Os corações azuis seguram o golpe e o monstro ainda se machuca', plus('thorns', 1)),
  syn('blindado', 'Blindado', up, ['armor', 'iframes'], 'Capacete, colete e atitude.', 'Mais tempo sem poder ser machucado depois de um golpe', plus('iframes', 4)),
  syn('raspando', 'Passou Raspando', up, ['dodge', 'graze'], 'Quase! Mas é só quase.', 'Desviar e raspar nos tiros inimigos andam juntos', plus('dodge', 0.05)),
  syn('cameraLentaRaspao', 'Raspão em Câmera Lenta', up, ['slowBullets', 'graze'], 'Dá pra contar os gominhos do tiro.', 'Tiros lentos demoram mais perto de você e rendem mais raspões'),
  syn('menteZen', 'Mente Zen', up, ['still', 'slowBullets'], 'Respira. A bala é que se preocupa.', 'Bate 10% mais forte', times('damage', 1.1)),
  syn('calmaDesespero', 'Calma que eu me Desespero', down, ['panic', 'still'], 'Parar ou correr? Os dois não dá.', 'Um bônus pede você parado e o outro pede você correndo'),
  syn('equilibrioImpossivel', 'Equilíbrio Impossível', down, ['fullHp', 'lowHp'], 'Vida cheia e vida pela metade? Escolhe.', 'Um bônus pede a vida cheia e o outro pede um coração só'),
  syn('espinhoDeLonge', 'Espinho de Longe', down, ['thorns', 'knock'], 'Empurrou o monstro. O espinho não alcança.', 'Empurrar os monstros mantém eles longe dos seus espinhos'),
  syn('quemFogeNaoEncosta', 'Quem Foge não Encosta', down, ['thorns', 'fear'], 'Tanto susto que ninguém chega perto.', 'Monstros assustados não encostam em você e os espinhos ficam sem uso'),
  syn('ultimaVida', 'Última Vida', up, ['revive', 'lowHp'], 'Voltou da morte bravo.', 'Voltando da morte com pouca vida, você bate mais forte'),
  syn('susto', 'Susto Geral', up, ['panic', 'nova'], 'Levou o golpe? Tiro pra todo lado e pé na estrada.', 'Ao levar um golpe: um círculo de tiros e corrida'),
  syn('limpaTela', 'Limpa a Tela', up, ['nova', 'eraser'], 'Reset geral. Sem salvar.', 'Ao levar um golpe: um círculo de tiros e os tiros inimigos somem'),
  syn('adrenalinaDupla', 'Adrenalina Dupla', up, ['rage', 'panic'], 'Levou um golpe? Agora é pessoal.', 'Ao levar um golpe: atira mais rápido e corre mais'),
  syn('sedeDeSangue', 'Sede de Sangue', up, ['vampire', 'killHeal'], 'Dois jeitos de se curar. Um só de se sujar.', 'Curar por acertos e por abates juntos'),

  // ── Shape of the shot ──
  syn('doisCriticos', 'Dois Críticos', up, ['crit', 'echo'], 'O eco rola o dado de novo.', 'Cada repetição do tiro tem a sua chance de crítico'),
  syn('chuvaDeCritico', 'Chuva de Crítico', up, ['crit', 'multi'], 'Muita bala, muito crítico.', 'Cada tiro do grupo rola o crítico por conta própria', plus('crit', 0.05)),
  syn('metralhadoraDeSorte', 'Metralhadora de Sorte', up, ['crit', 'fast'], 'Atira tanto que o dado cansa.', 'Atirando muito rápido, o crítico aparece toda hora'),
  syn('leque', 'Leque Furador', up, ['pierce', 'multi'], 'Vários tiros, todos atravessando.', 'Os tiros atravessam e o grupo bate um pouco mais forte', plus('damage', 0.2)),
  syn('pinball', 'Pinball', up, ['pierce', 'bounce'], 'Vai, bate, volta e acerta de novo.', 'Os tiros atravessam, quicam e atravessam de novo', plus('range', 20)),
  syn('tiroBebado', 'Tiro Bêbado', down, ['homing', 'wobble'], 'Quer ir pro alvo mas cambaleia.', 'O tiro que procura o alvo e o que balança brigam entre si'),
  syn('rodaDeTiros', 'Roda de Tiros', up, ['back', 'side'], 'Tiro pra todo lado, sem preconceito.', 'Atira para frente, trás e lados'),
  syn('fogosEmDobro', 'Fogos em Dobro', up, ['echo', 'pop'], 'Estourou. De novo.', 'Cada tiro se repete e cada repetição estoura em quatro'),
  syn('tiroTroca', 'Troca de Tiro', down, ['twoshots'], 'Só o tiro mais novo vale. O outro vira enfeite.', 'Com dois itens de tipo de tiro, só o último pego funciona'),
  syn('embalo', 'Embalo', up, ['streak', 'killHeal'], 'Matando e se curando, não paro mais.', 'A sequência de abates rende cura e dano juntos'),
  syn('corredorPolones', 'Corredor Polonês', up, ['streak', 'pierce'], 'Um tiro, vários abates, um só embalo.', 'Os tiros que atravessam fazem a sequência de abates subir rápido'),
  syn('planoDeTreino', 'Plano de Treino', up, ['growth', 'tea'], 'Treinou, tomou chá, ficou forte.', 'Cada sala limpa cura e aumenta o dano'),
  syn('salaLimpa', 'Sala Limpa', up, ['clearShield', 'growth'], 'Cada sala limpa: casco e músculo.', 'Cada sala limpa dá um coração azul e aumenta o dano'),
  syn('terraArrasada', 'Terra Arrasada', up, ['killBoom', 'contagion'], 'Morreu, explodiu, espalhou.', 'Monstros que morrem explodem e passam fogo e veneno adiante'),

  // ── Plain stats that still combine ──
  syn('lancaChamas', 'Lança-Chamas', up, ['fast', 'fire'], 'Atira tanto que o fogo nunca apaga.', 'Atirando muito rápido, a queimadura é renovada o tempo todo'),
  syn('rajadaEmDobro', 'Rajada em Dobro', up, ['fast', 'echo'], 'Tá-tá-tá-tá... e o eco.', 'Atirando muito rápido, o eco enche a tela de tiros'),
  syn('peLigeiro', 'Pé Ligeiro', up, ['quick', 'dodge'], 'Quando vê, já passou.', 'Andando rápido, desvia melhor', plus('dodge', 0.05)),
  syn('fugaVeloz', 'Fuga Veloz', up, ['quick', 'panic'], 'Levou o golpe? Sumiu.', 'Ao levar um golpe, a corrida fica ainda mais rápida'),
  syn('saudeDeFerro', 'Saúde de Ferro', up, ['tanky', 'fullHp'], 'Com tanta vida, é fácil estar cheio.', 'Depois de levar um tiro, fica um pouco mais de tempo invulnerável', plus('iframes', 6)),
  syn('gordoDemais', 'Gordo Demais', down, ['tanky', 'lowHp'], 'Com tanta vida, quando é que fica crítico?', 'Com muitos corações, é difícil chegar a um coração só: o bônus quase nunca vale'),
  syn('cascaGrossa', 'Casca Grossa', up, ['tanky', 'thorns'], 'Aguenta e devolve.', 'Muitos corações e espinhos: aguenta o contato e devolve'),
  syn('laserDeLonge', 'Laser de Longe', up, ['far', 'laser'], 'Daqui eu pego até o vizinho.', 'O laser alcança mais longe'),
  syn('miraLonga', 'Mira Longa', up, ['far', 'homing'], 'Vê de longe e vai até lá.', 'Os tiros vão mais longe (alcance +20)', plus('range', 20)),
  syn('compraCerta', 'Compra Certa', up, ['reveal', 'discount'], 'Sabe onde fica a loja e paga menos.', 'Com o mapa inteiro e desconto, a loja é achada fácil e fica mais barata'),

  // ── More ways for the older mechanics to meet others ──
  syn('chaEBolo', 'Chá com Bolo', up, ['tea', 'killHeal'], 'Café da tarde: cura por tudo que é lado.', 'Curar ao limpar salas e ao abater monstros'),
  syn('banquete', 'Banquete', up, ['vampire', 'pierce'], 'Um tiro, vários acertos, uma só refeição.', 'Tiros que atravessam contam um acerto em cada monstro e curam mais rápido'),
  syn('mordidaRapida', 'Mordida Rápida', up, ['vampire', 'fast'], 'Muita bala, muita mordida.', 'Atirando muito rápido, os acertos que curam vêm mais depressa'),
  syn('chuvaDeCacos', 'Chuva de Cacos', up, ['split', 'bounce'], 'Quebrou, quicou, quebrou de novo.', 'Os estilhaços também quicam nas paredes'),
  syn('cacosTeleguiados', 'Cacos Teleguiados', up, ['split', 'homing'], 'Cada caco sabe pra onde ir.', 'Os estilhaços também fazem curva até o monstro'),
  syn('raivaExplosiva', 'Raiva Explosiva', up, ['rage', 'nova'], 'Levou o golpe? Bala e bala rápida.', 'Ao levar um golpe: um círculo de tiros e a fúria de atirar rápido'),
  syn('cobraCega', 'Cobra Cega', up, ['wobble', 'pierce'], 'Serpenteia e atravessa tudo.', 'Os tiros que balançam e atravessam varrem uma faixa larga'),
  syn('lequeDuplo', 'Leque Duplo', up, ['back', 'multi'], 'Um leque pra frente, outro pra trás.', 'Vários tiros saem para frente e vários para trás'),
  syn('cruzDeTiros', 'Cruz de Tiros', up, ['side', 'multi'], 'Um leque no meio e tiros nas laterais.', 'Vários tiros à frente e um para cada lado'),
  syn('janelaDeOportunidade', 'Janela de Oportunidade', up, ['eraser', 'iframes'], 'Tela limpa e tempo de sobra.', 'Ao levar um golpe, os tiros somem e você demora mais para ser tocado de novo'),
  syn('ressurreicaoExplosiva', 'Ressurreição Explosiva', up, ['revive', 'nova'], 'Voltou da morte atirando pra todo lado.', 'Ao voltar da morte: um círculo de tiros'),
  syn('ressurreicaoLimpa', 'Ressurreição Limpa', up, ['revive', 'eraser'], 'Voltou e já limpou a bagunça.', 'Ao voltar da morte, os tiros inimigos somem'),
  syn('faltaCobrada', 'Falta Cobrada', up, ['whistle', 'nova'], 'Apitou, congelou, bateu a falta.', 'Ao levar um golpe: monstros congelam e um círculo de tiros sai'),

  // ── Coins and luck ──
  syn('chuvaDeDinheiro', 'Chuva de Dinheiro', up, ['coinDmg', 'magnet'], 'O ímã junta, a carteira pesa, o dano sobe.', 'O ímã junta as moedas mais rápido e o dano cresce com elas'),
  syn('fabricaDeMoeda', 'Fábrica de Moeda', up, ['coinDmg', 'killCoin'], 'Mata, cata e bate mais forte.', 'Monstros soltam moedas e as moedas viram dano'),
  syn('taCaro', 'Tá Caro', down, ['coinDmg', 'discount'], 'Economizar pra gastar. Pra bater menos.', 'Gastar na loja tira o dano que as moedas davam'),
  syn('sorteGrande', 'Sorte Grande', up, ['luck', 'crit'], 'A sorte e o dado combinam.', 'Mais sorte e mais crítico', plus('crit', 0.05)),
  syn('sorteNoJogo', 'Sorte no Jogo', up, ['luck', 'killCoin'], 'Moeda cai de todo lado.', 'Mais moedas caem das salas e dos monstros'),

  // ── Laser ──
  syn('espelho', 'Espelho', up, ['laser', 'bounce'], 'Sete anos de azar. Só pro monstro.', 'O laser rebate na parede e continua'),
  syn('prisma', 'Prisma', up, ['laser', 'multi'], 'Um laser vira um leque.', 'Vários lasers por vez, cada um um pouco mais forte', times('damage', 1.1)),
  syn('macarico', 'Maçarico', up, ['laser', 'fire'], 'Passou a linha, queimou todo mundo.', 'O laser queima todos os monstros da linha'),
  syn('miraLaser', 'Mira Laser', up, ['laser', 'mark'], 'Um ponto vermelho e adeus.', 'O laser marca todos os monstros da linha'),
  syn('laserTeimoso', 'Laser Teimoso', down, ['laser', 'homing'], 'Laser não faz curva. Pergunta pro gato.', 'O laser vai reto: tiros que fazem curva não ajudam'),
  syn('linhaTorta', 'Linha Torta', down, ['laser', 'wobble'], 'Laser torto não existe.', 'O laser não balança: o efeito se perde'),

  // ── Bolt (pilha) ──
  syn('pilhaNaPoca', 'Pilha na Poça', up, ['raio', 'wet'], 'Pilha molhada nunca foi boa ideia.', 'O raio dá curto-circuito nos monstros molhados'),
  syn('pilhaNoOleo', 'Pilha no Óleo', up, ['raio', 'oil'], 'Faísca no óleo: churrasco.', 'O raio bota fogo nos monstros oleosos'),
  syn('redeEletrica', 'Rede Elétrica', up, ['raio', 'chain'], 'Mais gambiarra, mais pulos.', 'O raio pula mais vezes entre os monstros'),
  syn('tempestade', 'Tempestade', up, ['raio', 'multi'], 'Vários raios de uma vez.', 'Cada tiro do grupo é um raio que procura o seu monstro'),
  syn('trovao', 'Trovão', up, ['raio', 'crit'], 'Relâmpago e trovão: o crítico acerta forte.', 'O raio também rola o crítico'),
  syn('raioTeimoso', 'Raio Teimoso', down, ['raio', 'homing'], 'O raio já procura o alvo sozinho.', 'Tiros que fazem curva não mudam nada para o raio'),
  syn('pilhaNaoQuica', 'Pilha que não Quica', down, ['raio', 'bounce'], 'Raio não quica, ele pula.', 'O raio não quica nas paredes: o efeito se perde'),

  // ── Firecracker ──
  syn('cachoDeBombinhas', 'Cacho de Bombinhas', up, ['bomba', 'multi'], 'Uma, duas, três. Todas ao mesmo tempo.', 'Várias bombinhas por vez'),
  syn('segundaRodada', 'Segunda Rodada', up, ['bomba', 'echo'], 'Mais uma rodada!', 'Cada bombinha tem uma irmã logo atrás'),
  syn('bombaTeleguiada', 'Bomba Teleguiada', up, ['bomba', 'homing'], 'A bombinha acha o monstro sozinha.', 'As bombinhas fazem curva até o monstro mais perto'),
  syn('dominoDeBombas', 'Efeito Dominó', up, ['bomba', 'killBoom'], 'Explosão chama explosão.', 'Bombinhas e abates que explodem encadeiam explosões'),
  syn('estouraPrimeiro', 'Estoura Primeiro', down, ['bomba', 'pierce'], 'A bomba explode no primeiro monstro.', 'A bombinha explode no primeiro monstro: atravessar não serve'),
  syn('bombaSemPipoca', 'Bombinha Sem Pipoca', down, ['bomba', 'pop'], 'Bombinha não estoura duas vezes.', 'A bombinha não se divide: o efeito se perde'),

  // ── Slipper ──
  syn('chineloQuente', 'Chinelo Quente', up, ['bumerangue', 'fire'], 'Queima na ida e na volta.', 'O chinelo queima o monstro na ida e na volta'),
  syn('chineladas', 'Chineladas', up, ['bumerangue', 'knock'], 'Empurra na ida, empurra na volta.', 'O chinelo empurra o monstro nas duas passadas'),
  syn('chuvaDeChinelos', 'Chuva de Chinelos', up, ['bumerangue', 'multi'], 'A mãe tá brava. Todos os chinelos.', 'Vários chinelos de uma vez'),
  syn('chineloTeimoso', 'Chinelo Teimoso', down, ['bumerangue', 'homing'], 'O chinelo só volta pra você.', 'O chinelo não faz curva: o efeito se perde'),
  syn('chineloNaoQuica', 'Chinelo Não Quica', down, ['bumerangue', 'bounce'], 'Chinelo de mãe não quica.', 'O chinelo não quica nas paredes: o efeito se perde'),

  // ── Gas canister ──
  syn('vazamento', 'Vazamento', up, ['botijao', 'fire'], 'Gás e fogo: o churrasco saiu do controle.', 'O jato de gás explode quando acaba'),
  syn('faiscaNoGas', 'Faísca no Gás', up, ['botijao', 'shock'], 'O que poderia dar errado?', 'O jato de gás explode quando acaba'),
  syn('churrasqueira', 'Churrasqueira', up, ['botijao', 'multi'], 'Vários jatos, a mesma fumaça.', 'Vários jatos de gás de uma vez'),
  syn('postoDeGasolina', 'Posto de Gasolina', up, ['botijao', 'still'], 'Parado carregando: o gás sai mais forte.', 'Carregando o botijão parado, o jato bate mais forte'),
  syn('gasToxico', 'Gás Tóxico', up, ['botijao', 'poison'], 'Respirar não é recomendado.', 'Quem fica no jato leva veneno a cada pulso'),
  syn('gasNaoRepete', 'Gás não Repete', down, ['botijao', 'echo'], 'O botijão só solta uma vez.', 'O botijão não repete o jato: o efeito se perde'),
  syn('gasSemTruque', 'Gás Sem Truque', down, ['botijao', 'chaosShot'], 'O dado não mexe no gás.', 'O jato de gás ignora os truques do dado'),

  // ── Ghost sheet ──
  syn('almaPenada', 'Alma Penada', up, ['lencol', 'pierce'], 'Passa por tudo. Parede e monstro.', 'Os tiros fantasma atravessam monstros também e batem um pouco mais forte', plus('damage', 0.2)),
  syn('fantasmaPerseguidor', 'Fantasma Perseguidor', up, ['lencol', 'homing'], 'Te segue até em casa.', 'Os tiros fantasma fazem curva até o monstro, atravessando as pedras'),
  syn('fantasmaDePinball', 'Fantasma de Pinball', up, ['lencol', 'bounce'], 'Quica na parede e atravessa o resto.', 'Os tiros fantasma quicam nas paredes da sala e atravessam o resto'),
  syn('lencolInflamavel', 'Lençol Inflamável', down, ['lencol', 'fire'], 'Pergunta pra vovó o que acontece.', 'Fogo no lençol: bate menos e atira mais devagar', (s) => { s.damage *= 0.9; s.fireDelay += 1; }),
  syn('lencolMolhado', 'Lençol Molhado', down, ['lencol', 'wet'], 'Molhou, pesou, caiu.', 'O lençol molhado pesa: atira mais devagar', plus('fireDelay', 1)),

  // ── Rocket ──
  syn('petComAlcool', 'Pet com Álcool', up, ['foguete', 'fire'], 'Combustível de verdade. Cuidado.', 'A explosão do foguete queima os monstros'),
  syn('combustivel', 'Combustível', up, ['foguete', 'oil'], 'Óleo no foguete: mais explosão.', 'O foguete explode 10% mais forte (com fogo junto, vira combustão)', times('damage', 1.1)),
  syn('missil', 'Míssil', up, ['foguete', 'homing'], 'O foguete acha o monstro sozinho.', 'O foguete faz curva até o monstro mais perto'),
  syn('coiceDoFoguete', 'Coice do Foguete', up, ['foguete', 'knock'], 'Empurra todo mundo pra longe.', 'A explosão do foguete empurra os monstros'),
  syn('fogueteQueEstoura', 'Estoura Primeiro, Foguete', down, ['foguete', 'pierce'], 'O foguete explode no primeiro.', 'O foguete explode no primeiro monstro: atravessar não serve'),
  syn('fogueteSemPipoca', 'Foguete Sem Pipoca', down, ['foguete', 'pop'], 'Já tem explosão. Chega.', 'O foguete não se divide: o efeito se perde'),

  // ── Sound wave ──
  syn('graveEstourado', 'Grave Estourado', up, ['onda', 'knock'], 'O paredão empurra o bairro todo.', 'A onda empurra os monstros ainda mais longe'),
  syn('sustoSonoro', 'Susto Sonoro', up, ['onda', 'fear'], 'Barulho que ninguém aguenta.', 'Os monstros fogem da onda'),
  syn('microfonia', 'Microfonia', up, ['onda', 'shock'], 'Fio solto no microfone.', 'A onda também dá choque'),
  syn('paredao', 'Paredão', up, ['onda', 'multi'], 'Várias caixas ao mesmo tempo.', 'Várias ondas de uma vez'),
  syn('ondaJaAtravessa', 'Onda já Atravessa', down, ['onda', 'pierce'], 'Som não precisa de ajuda pra atravessar.', 'A onda já atravessa os monstros: o efeito se perde'),
  syn('ondaNaoFazCurva', 'Onda não Faz Curva', down, ['onda', 'homing'], 'Som vai reto, que nem vizinho.', 'A onda não faz curva: o efeito se perde'),
];

/** Which synergies a build has, in table order. */
export const SYNERGY_BY_ID: ReadonlyMap<string, Synergy> = new Map(SYNERGIES.map((s) => [s.id, s]));

export function activeSynergies(stats: Stats, shotItems: number): Synergy[] {
  const tags = tagsOf(stats, shotItems);
  return SYNERGIES.filter((s) => s.needs.every((t) => tags.has(t)));
}
