import type { ShotKind } from './shots';
import type { NumericStat } from './types';

/** One change an item makes to a stat: add to it or multiply it. */
export interface ItemMod {
  stat: NumericStat;
  op: 'add' | 'mul';
  value: number;
}

/** The families an item belongs to: owning three of one family sets off its bonus (see synergy.ts). */
export type FamilyId =
  | 'mae' | 'churrasco' | 'junina' | 'rua' | 'camelo' | 'obra' | 'boteco'
  | 'futebol' | 'retro' | 'folclore' | 'fe' | 'praia' | 'escola';

/**
 * What an item is. `name` and `quip` are what the player sees on pickup and in the shop
 * (a joke or a reference, never the numbers); `text` is the real effect, shown only in the
 * Mochila. Items without a hand-written `text` get one built from their mods.
 */
export interface ItemSpec {
  name: string;
  quip: string;
  fam: FamilyId;
  mods: ItemMod[];
  /** Only a boss's reward and the sacrifice room give a rare item. */
  rare?: boolean;
  /** A shot item: the build shoots this kind while it is the newest shot item. */
  shot?: ShotKind;
  text?: string;
}

const a = (stat: NumericStat, value: number): ItemMod => ({ stat, op: 'add', value });
const m = (stat: NumericStat, value: number): ItemMod => ({ stat, op: 'mul', value });
const defineItems = <T extends Record<string, ItemSpec>>(items: T): T => items;

export const ITEM_DATA = defineItems({
  // ── The first thirty, refined ──
  cafe: { name: "Café Coado na Meia", quip: "Passou da conta, mas acordou o bairro.", fam: "mae", text: "Atira mais rápido", mods: [a("fireDelay", -2)] },
  bota: { name: "Chinelo Turbinado", quip: "Chinelo de dedo com motor de fusca.", fam: "rua", text: "Anda mais rápido", mods: [a("speed", 15)] },
  luneta: { name: "Binóculo Fundo de Garrafa", quip: "Enxerga o futuro. E o fundo do copo.", fam: "boteco", text: "Tiros vão mais longe e o mapa inteiro aparece", mods: [a("range", 45), a("reveal", 1)] },
  pimenta: { name: "Molho de Pimenta Vencido", quip: "Venceu em 2019. Ainda queima.", fam: "churrasco", text: "Tiros mais fortes e botam fogo no monstro", mods: [a("damage", 0.5), a("fire", 1)] },
  coracao: { name: "Coração de Galinha", quip: "Um coração a mais. De galinha, mas serve.", fam: "mae", text: "Mais um coração de vida", mods: [a("maxHp", 2)] },
  estilingue: { name: "Bodoque", quip: "Não aponta pra vidraça do vizinho.", fam: "rua", text: "Tiros mais rápidos e longos, empurram o monstro", mods: [a("shotSpeed", 40), a("range", 15), a("knock", 1)] },
  trevo: { name: "Cacho de Uva Podre", quip: "Sete uvas na virada. Duas estavam podres.", fam: "fe", text: "Dois tiros de uma vez, um pouco mais lentos; envenenam", mods: [a("shotCount", 1), a("fireDelay", 4), a("poison", 1)] },
  agulha: { name: "Dente de Leite", quip: "A fada passou e deixou só o buraco.", fam: "escola", text: "Tiros atravessam inimigos e às vezes acertam em cheio (10% de crítico)", mods: [a("pierce", 1), a("crit", 0.1)] },
  bigorna: { name: "Tijolo Baiano", quip: "Quem joga pra cima, recebe de volta.", fam: "obra", text: "Tiros muito fortes e mais lentos; empurram bastante", mods: [m("damage", 1.6), a("fireDelay", 3), a("knock", 2)] },
  lupa: { name: "Bola de Gude Gigante", quip: "Perdi minhas bolinhas. Achei uma gigante.", fam: "rua", text: "Tiros maiores, um pouco mais fortes, quicam uma vez", mods: [a("shotSize", 1.5), a("damage", 0.3), a("bounce", 1)] },
  ricochete: { name: "Chiclete Mascado", quip: "Debaixo da carteira desde 1998.", fam: "escola", text: "Tiros quicam uma vez nas paredes", mods: [a("bounce", 1)] },
  teleguiado: { name: "Olho de Vidro", quip: "O olho da vovó não pisca. Nem erra.", fam: "folclore", text: "Tiros fazem curva até o alvo mais perto e marcam o monstro (ele leva 15% a mais)", mods: [a("homing", 1), a("mark", 1)] },
  escudo: { name: "Tampa de Panela", quip: "Defesa de mãe: nada passa.", fam: "mae", text: "Bloqueia um golpe e recarrega em 8 segundos; os tiros empurram os monstros", mods: [a("shield", 1), a("knock", 1)] },
  vampiro: { name: "Dentadura de Vampiro", quip: "Troca a dentadura. E a dieta.", fam: "folclore", text: "A cada 3 acertos, recupera meio coração; com um coração só, bate 50% mais forte", mods: [a("vampire", 1), a("lowHp", 1)] },
  martelo: { name: "Marreta do Pedreiro", quip: "Tá quebrando? Quebra mais.", fam: "obra", text: "Muito mais dano, atira mais devagar, empurra forte", mods: [a("damage", 1), a("fireDelay", 4), a("knock", 3)] },
  arco: { name: "Espeto de Churrasco", quip: "Furou o pão de alho. Furou o monstro.", fam: "churrasco", text: "Tiros muito rápidos, atravessam monstros e batem um pouco mais forte; atira mais devagar", mods: [a("shotSpeed", 80), a("damage", 0.3), a("fireDelay", 3), a("pierce", 1)] },
  pocaoAzul: { name: "Energético Genérico", quip: "Dá asas. Só não diz pra onde.", fam: "camelo", text: "Anda e atira mais rápido; leva um instante a mais para ser machucado de novo", mods: [a("speed", 12), a("fireDelay", -2), a("iframes", 4)] },
  pocaoVerde: { name: "Marmita da Vó", quip: "Cabe mais um bocadinho. Sempre cabe.", fam: "mae", text: "Mais dois corações, anda mais devagar", mods: [a("maxHp", 4), a("speed", -12)] },
  laser: { name: "Ponteiro Laser do Camelô", quip: "Apontou pro gato. Apontou pro avião.", fam: "camelo", text: "Tiro vira um laser que atravessa tudo na linha", mods: [a("fireDelay", 4)], shot: "laser" },
  raio: { name: "Pilha de Controle Remoto", quip: "Gastou. Mas ainda dá choque na língua.", fam: "retro", text: "Tiro vira um raio que se curva até o inimigo, pula entre alvos e dá choque", mods: [a("fireDelay", 2), m("damage", 0.5)], shot: "raio" },
  bomba: { name: "Bombinha de São João", quip: "Joga longe! Mais longe! MAIS LONGE!", fam: "junina", text: "Tiros explodem e quebram pedras e caixotes", mods: [a("fireDelay", 3)], shot: "bomba" },
  bumerangue: { name: "Chinelo da Mãe", quip: "Ela erra o gato. Nunca erra você.", fam: "mae", text: "O tiro vai e volta, acertando na ida e na volta", mods: [a("fireDelay", 2)], shot: "bumerangue" },
  botijao: { name: "Botijão de Gás", quip: "Troca por um cheio. Cheiro de problema.", fam: "churrasco", text: "Segure a mira para carregar; solte para um jato que fica na tela e queima quem ficar nele", mods: [], shot: "botijao" },
  lencol: { name: "Lençol de Fantasma", quip: "Buuu! Dois furinhos e muita coragem.", fam: "folclore", text: "Tiros atravessam pedras, caixotes e pilares; os monstros se assustam e fogem", mods: [a("fear", 1)], shot: "lencol" },
  estilhaco: { name: "Estilhaço de Vidro", quip: "Quebrou o copo. Quebrou o clima.", fam: "rua", text: "Cada tiro que acerta racha em dois estilhaços contra os monstros (com Chiclete ou Olho de Vidro, eles herdam o efeito); 5% de crítico; não faz efeito no duelo", mods: [a("split", 1), a("crit", 0.05)] },
  cebola: { name: "Casca de Cebola", quip: "Chorou? Foi a cebola. Fala a verdade.", fam: "mae", text: "Depois de levar dano, atira bem mais rápido por 5 segundos; seus tiros molham", mods: [a("rage", 1), a("wet", 1)] },
  boldo: { name: "Chá de Boldo", quip: "Amargo igual a vida. Mas assenta.", fam: "mae", text: "Limpar uma sala cura meio coração", mods: [a("tea", 1)] },
  coroa: { name: "Coroa de Lata", quip: "Vale mais pelo brilho que pelo metal.", fam: "camelo", rare: true, text: "Um coração a mais, tiros mais fortes e mais longos, mais sorte", mods: [a("maxHp", 2), a("damage", 0.5), a("range", 20), a("luck", 2)] },
  estrela: { name: "Estrela Cadente", quip: "Faz um pedido. Ela já estava de saída.", fam: "fe", rare: true, text: "Um tiro a mais por vez, um pouco mais lentos, tiros 15% mais fortes e um pouco de sorte", mods: [a("shotCount", 1), a("fireDelay", 3), m("damage", 1.15), a("luck", 1)] },
  relogio: { name: "Relógio Parado", quip: "Duas vezes por dia, tá certo.", fam: "retro", rare: true, text: "Atira mais rápido e anda um pouco mais rápido; parado, bate mais forte", mods: [a("fireDelay", -2), a("speed", 10), a("still", 1)] },

  // ── Casa da Mãe ──
  panela: { name: "Panela de Pressão", quip: "Chiando desde 1987. Vai explodir.", fam: "mae", mods: [a("nova", 1), a("speed", -4)] },
  croche: { name: "Colcha de Crochê", quip: "Feia, quentinha e cheia de amor.", fam: "mae", mods: [a("clearShield", 1)] },
  retrato: { name: "Retrato da Vovó", quip: "Os olhos te seguem. E te julgam.", fam: "mae", mods: [a("mark", 1)] },
  colher: { name: "Colher de Pau", quip: "Ameaça de mãe: 100% de eficácia.", fam: "mae", mods: [a("knock", 2), a("damage", 0.3), a("fireDelay", 1)] },
  bencao: { name: "Bênção da Vó", quip: "Deus abençoe. E a arruda também.", fam: "mae", rare: true, mods: [a("maxHp", 2), a("armor", 2), a("nova", 1)] },
  pratoFeito: { name: "Prato Feito", quip: "Arroz, feijão, ovo e bife. Tá pago.", fam: "mae", mods: [a("maxHp", 2), a("speed", -6)] },
  casaco: { name: "Casaco de Lã", quip: "Fez 40 graus. Ela mandou levar.", fam: "mae", mods: [a("iframes", 8), a("speed", -6)] },
  bolo: { name: "Bolo de Fubá", quip: "Sobrou um pedaço. Só um.", fam: "mae", mods: [a("killHeal", 1)] },
  maionese: { name: "Maionese Vencida", quip: "Ontem estava boa. Hoje tem vida própria.", fam: "mae", mods: [a("poison", 1), a("fireDelay", 1)] },
  oleo: { name: "Óleo de Fritura", quip: "Usado desde a Copa de 94.", fam: "mae", mods: [a("oil", 1), a("damage", 0.2)] },
  geladeira: { name: "Geladeira Velha", quip: "Nunca desliga. Nunca descongela. Nunca explica.", fam: "mae", mods: [a("ice", 1), a("armor", 1)] },
  ventilador: { name: "Ventilador de Teto", quip: "Gira, gira e o calor continua.", fam: "mae", mods: [a("orbit", 2), a("fireDelay", 1)] },
  cacto: { name: "Cacto de Estimação", quip: "Só ele aguenta a rega mensal.", fam: "mae", mods: [a("thorns", 1), a("dodge", 0.06)] },
  ima: { name: "Ímã de Abacaxi", quip: "Gruda em tudo. Principalmente em moeda.", fam: "mae", mods: [a("magnet", 1), a("luck", 1)] },

  // ── Churrasco ──
  brasa: { name: "Brasa Acesa", quip: "Não encosta. Ou encosta e conta a história.", fam: "churrasco", mods: [a("fire", 1), a("fireDelay", 1)] },
  carvao: { name: "Saco de Carvão", quip: "Sujou tudo. Mas sem ele não tem festa.", fam: "churrasco", mods: [a("contagion", 1), a("damage", 0.2)] },
  fogao: { name: "Fogão de 4 Bocas", quip: "Todas acesas. A conta de gás agradece.", fam: "churrasco", rare: true, mods: [a("fire", 1), a("orbit", 2), a("damage", 0.3)] },
  picanha: { name: "Picanha na Brasa", quip: "A capa de gordura é sagrada.", fam: "churrasco", rare: true, mods: [a("maxHp", 4), a("damage", 0.5), a("killHeal", 1)] },
  fumaca: { name: "Fumaça de Churrasqueira", quip: "Vai no cabelo, na roupa e na alma.", fam: "churrasco", mods: [a("fear", 1), a("dodge", 0.08)] },
  avental: { name: "Avental Engordurado", quip: "Quem aguenta o calor ganha o avental.", fam: "churrasco", mods: [a("oil", 1), a("lowHp", 1)] },

  // ── Festa Junina ──
  estalinho: { name: "Estalinho", quip: "Joga no chão e o vizinho grita.", fam: "junina", mods: [a("crit", 0.12), a("shotSpeed", 20)] },
  rojao: { name: "Rojão de Vara", quip: "Aponta pra cima. Dessa vez, aponta mesmo.", fam: "junina", mods: [a("killBoom", 1), a("damage", 0.2)] },
  bexiga: { name: "Bexiga Cheia", quip: "Só estoura quando você mais precisa.", fam: "junina", mods: [a("dodge", 0.12)] },
  pipoca: { name: "Balde de Pipoca", quip: "Cinema em casa. O vizinho é o filme.", fam: "junina", mods: [a("pop", 1), a("shotSize", 0.5)] },
  foguete: { name: "Foguete de Garrafa Pet", quip: "Ciência de sábado à tarde.", fam: "junina", mods: [a("fireDelay", 4)], shot: "foguete" },
  quadrilha: { name: "Quadrilha Junina", quip: "Olha a cobra! É mentira!", fam: "junina", mods: [a("side", 1), a("fireDelay", 1)] },
  fogueira: { name: "Fogueira de São João", quip: "Pula e reza pra não queimar.", fam: "junina", mods: [a("fire", 1), a("thorns", 1)] },

  // ── Rua ──
  pipa: { name: "Pipa com Cerol", quip: "Linha cortante. Pergunta pro motoqueiro.", fam: "rua", mods: [a("wobble", 1), a("range", 30)] },
  peteca: { name: "Peteca", quip: "Vai e volta. Quase nunca cai.", fam: "rua", mods: [a("back", 1)] },
  bambole: { name: "Bambolê", quip: "Gira, gira. Quem ficou tonto?", fam: "rua", mods: [a("orbit", 1), a("knock", 1)] },
  pistola: { name: "Pistola d'Água", quip: "Guerra de domingo. Ninguém sai seco.", fam: "rua", mods: [a("wet", 1), a("fireDelay", -1)] },
  mangueira: { name: "Mangueira do Quintal", quip: "A vizinha avisou: tá molhando a rua.", fam: "rua", mods: [a("wet", 1), a("shotSize", 1), a("knock", 1)] },
  balde: { name: "Balde de Água Suja", quip: "Passa o pano. Passa a culpa.", fam: "rua", mods: [a("wet", 1), a("poison", 1)] },
  pastel: { name: "Pastel de Feira", quip: "Pastel de vento não vale. Esse é de queijo.", fam: "rua", mods: [a("oil", 1), a("maxHp", 2)] },
  graxa: { name: "Graxa de Corrente", quip: "Escorrega pra todo lado. Inclusive os problemas.", fam: "rua", mods: [a("oil", 1), a("speed", 10)] },
  gingado: { name: "Gingado de Capoeira", quip: "Ginga, ginga. O corpo desvia sozinho.", fam: "rua", mods: [a("dodge", 0.12), a("speed", 6)] },
  espingarda: { name: "Espingarda de Rolha", quip: "Tiro certeiro. Pena que é de rolha.", fam: "rua", mods: [a("damage", 0.4), a("shotSpeed", 60), a("spread", -0.1), a("fireDelay", 2), a("crit", 0.08)] },
  sirene: { name: "Sirene de Viatura", quip: "Wiu wiu wiu. Todo mundo corre.", fam: "rua", mods: [a("fear", 1), a("speed", 6)] },
  raiva: { name: "Buzinaço no Trânsito", quip: "Buzina é o idioma oficial.", fam: "rua", mods: [a("panic", 1), a("damage", 0.2)] },

  // ── Camelô ──
  gato: { name: "Gato de Luz", quip: "A gambiarra que ninguém admite ter feito.", fam: "camelo", mods: [a("shock", 1), a("fireDelay", -1)] },
  taser: { name: "Taser Importado", quip: "Descarga garantida. A garantia, não.", fam: "camelo", mods: [a("shock", 1), a("damage", 0.3), a("fireDelay", 1)] },
  sushi: { name: "Sushi de Posto", quip: "Vendeu bem. Pra quem comeu, nem tanto.", fam: "camelo", mods: [a("poison", 2), a("speed", -8)] },
  cofrinho: { name: "Cofrinho de Porquinho", quip: "Quebra só em caso de emergência.", fam: "camelo", mods: [a("coinDmg", 1), a("luck", 1)] },
  cupom: { name: "Cupom de Desconto", quip: "Válido até ontem. Na loja aceitam.", fam: "camelo", mods: [a("discount", 1)] },
  corrente: { name: "Corrente de Ouro", quip: "Ouro 18k. Garantia de 3 dias.", fam: "camelo", mods: [a("luck", 2), a("magnet", 1)] },
  mapa: { name: "Mapa do Tesouro", quip: "X marca o lugar. Ninguém sabe quem desenhou.", fam: "camelo", mods: [a("reveal", 1), a("luck", 1)] },
  piniata: { name: "Piñata de Burro", quip: "Bate até soltar. Paciência e vara.", fam: "camelo", mods: [a("killCoin", 1), a("knock", 1)] },

  // ── Obra ──
  trena: { name: "Trena de Aço", quip: "Mede três vezes. Corta errado igual.", fam: "obra", mods: [a("range", 60), a("shotSpeed", 20)] },
  capacete: { name: "Capacete Amassado", quip: "Sem capacete não entra. Com, também não.", fam: "obra", mods: [a("armor", 2), a("speed", -4)] },
  colete: { name: "Colete Refletivo", quip: "Visível a 3 km. Ajuda pouco aqui.", fam: "obra", mods: [a("iframes", 10), a("grazeDmg", 1)] },
  arame: { name: "Arame Farpado", quip: "Cerca elétrica de pobre.", fam: "obra", mods: [a("thorns", 1), a("bounce", 1)] },
  fio: { name: "Fio Desencapado", quip: "Não encosta. Ou encosta e vira lenda.", fam: "obra", mods: [a("shock", 2), a("fireDelay", 1)] },
  pararaio: { name: "Para-raios", quip: "Atrai o problema pra ele não te atrair.", fam: "obra", mods: [a("grazeShock", 1)] },
  betoneira: { name: "Betoneira", quip: "Gira o dia todo. O dia é longo.", fam: "obra", mods: [a("knock", 2), a("damage", 0.5), a("fireDelay", 3)] },

  // ── Boteco ──
  isqueiro: { name: "Isqueiro de Posto", quip: "Falha 9 em 10. Hoje é o 10.", fam: "boteco", mods: [a("fire", 1), a("fireDelay", -1)] },
  pinga: { name: "Uma Dose de Pinga", quip: "Pra esquentar. Pro santo. Pro azar.", fam: "boteco", mods: [a("oil", 1), a("wobble", 1)] },
  dado: { name: "Dado Viciado", quip: "Sempre dá seis. Quando dá.", fam: "boteco", mods: [a("crit", 0.12), a("fireDelay", -1)] },
  bingo: { name: "Cartela de Bingo", quip: "Falta só um número. Sempre falta.", fam: "boteco", mods: [a("luck", 1), a("streak", 1)] },
  alvo: { name: "Alvo de Dardos", quip: "Na mosca! Ou na parede. Ou no Zé.", fam: "boteco", mods: [a("mark", 1), a("range", 30), a("shotSpeed", 20)] },
  sinuca: { name: "Taco de Sinuca", quip: "Bola oito na caçapa do canto.", fam: "boteco", mods: [a("bounce", 2), a("knock", 1)] },
  caixaSom: { name: "Caixa de Som do Vizinho", quip: "Domingo, 7h da manhã. Paredão.", fam: "boteco", mods: [a("fireDelay", 5)], shot: "onda" },

  // ── Futebol ──
  apito: { name: "Apito do Juiz", quip: "Falta! Todo mundo congela.", fam: "futebol", mods: [a("whistle", 1)] },
  placar: { name: "Placar Eletrônico", quip: "3 a 0 e a torcida ainda reclama.", fam: "futebol", mods: [a("streak", 1), a("damage", 0.2)] },
  raspao: { name: "Tênis Rasgado", quip: "Pisou na bola? Corre mais.", fam: "futebol", mods: [a("speed", 18), a("iframes", 4)] },
  chuteira: { name: "Chuteira Furada", quip: "Dedão pra fora. Gol de placa.", fam: "futebol", mods: [a("knock", 2), a("speed", 8)] },
  camisa10: { name: "Camisa 10", quip: "Pesa a camisa. Pesa o nome.", fam: "futebol", rare: true, mods: [a("damage", 0.5), a("crit", 0.15), a("speed", 10)] },
  bola: { name: "Bola de Couro", quip: "Rolou? Chuta que é bola.", fam: "futebol", mods: [a("bounce", 1), a("shotSize", 1.5), a("knock", 1)] },

  // ── Retrô ──
  fitak7: { name: "Fita K7", quip: "Rebobina com lápis. Reza pra não enroscar.", fam: "retro", mods: [a("echo", 1), a("fireDelay", 1)] },
  televisao: { name: "Televisão de Tubo", quip: "Bate do lado que melhora.", fam: "retro", mods: [a("eraser", 1), a("dodge", 0.05)] },
  matrix: { name: "Pílula Azul", quip: "Tudo em câmera lenta. Até os seus problemas.", fam: "retro", mods: [a("slowBullets", 1), a("shotSpeed", 20)] },
  konami: { name: "Código Secreto", quip: "↑↑↓↓←→←→BA. Trinta vidas, ué.", fam: "retro", rare: true, mods: [a("revive", 1), a("damage", 0.2), a("speed", 8)] },
  antena: { name: "Antena de Bombril", quip: "Gira um pouco que pega a novela.", fam: "retro", mods: [a("homing", 1), a("chain", 1)] },
  orelhao: { name: "Orelhão", quip: "Alô? Mãe, tô sem crédito.", fam: "retro", rare: true, mods: [a("chain", 2), a("grazeShock", 1), a("damage", 0.4)] },
  tamagotchi: { name: "Bichinho Virtual", quip: "Morreu de fome em 5 minutos.", fam: "retro", mods: [a("orbit", 1), a("grazeHeal", 1)] },

  // ── Folclore ──
  saci: { name: "Redemoinho do Saci", quip: "Uma perna só, travessura em dobro.", fam: "folclore", mods: [a("dodge", 0.15), a("speed", 10)] },
  caipora: { name: "Máscara da Caipora", quip: "Fuma, avisa e some. Respeita a mata.", fam: "folclore", mods: [a("fear", 1), a("mark", 1)] },
  varejeira: { name: "Varejeira", quip: "Zumbido atrás da orelha. Zzz.", fam: "folclore", mods: [a("orbit", 1), a("damage", 0.2)] },
  cogumelo: { name: "Cogumelo Suspeito", quip: "Comeu? Agora o chão é lava.", fam: "folclore", mods: [a("poison", 2), a("shotSize", 1)] },
  pe: { name: "Pé de Feijão", quip: "Planta hoje, colhe um coração amanhã.", fam: "folclore", mods: [a("maxHp", 2), a("growth", 1)] },
  gripe: { name: "Gripe", quip: "Espirrou? Foi todo mundo.", fam: "folclore", mods: [a("contagion", 1), a("wet", 1)] },
  mula: { name: "Mula Sem Cabeça", quip: "Fogo na crina e coice de despedida.", fam: "folclore", mods: [a("fire", 1), a("knock", 2), a("speed", 10)] },
  boto: { name: "Chapéu do Boto", quip: "Some com a moça e aparece na festa.", fam: "folclore", mods: [a("wet", 1), a("luck", 1)] },
  sangue: { name: "Bolsa de Sangue", quip: "Tipo O. Sabor… duvidoso.", fam: "folclore", mods: [a("lowHp", 1), a("killHeal", 1)] },

  // ── Fé e Simpatia ──
  trevo4: { name: "Trevo de Quatro Folhas", quip: "Achou? Sorte. Perdeu? Azar.", fam: "fe", mods: [a("luck", 3), a("dodge", 0.05)] },
  figa: { name: "Figa de Madeira", quip: "Mau-olhado não passa. Nem cobrador.", fam: "fe", mods: [a("dodge", 0.12)] },
  anjo: { name: "Anjinho da Guarda", quip: "Chegou atrasado, mas chegou.", fam: "fe", mods: [a("armor", 2), a("dodge", 0.05)] },
  cueca: { name: "Cueca Vermelha", quip: "Virou o ano, virou a sorte.", fam: "fe", mods: [a("luck", 2), a("magnet", 1)] },
  terco: { name: "Terço Bento", quip: "Ave-Maria cheia de graça e de resistência.", fam: "fe", rare: true, mods: [a("armor", 4), a("clearShield", 1), a("eraser", 1)] },
  vela: { name: "Vela de Sétimo Dia", quip: "Acendeu pra um santo. Apagou pra outro.", fam: "fe", mods: [a("still", 1), a("fire", 1)] },

  // ── Praia ──
  picole: { name: "Picolé de Limão", quip: "Derrete rápido. Igual dinheiro no fim do mês.", fam: "praia", mods: [a("ice", 1), a("speed", 6)] },
  isopor: { name: "Caixa de Isopor", quip: "Gelo, cerveja e uma tampa que não fecha.", fam: "praia", mods: [a("ice", 1), a("knock", 1)] },
  minhoca: { name: "Minhoca no Anzol", quip: "Isca viva. Pesca de trouxa.", fam: "praia", mods: [a("mark", 1), a("magnet", 1)] },
  pescador: { name: "Chapéu de Pescador", quip: "Dormiu na vara. O peixe agradeceu.", fam: "praia", mods: [a("still", 1), a("luck", 1)] },
  domingo: { name: "Domingo de Sol", quip: "Protetor 70, guarda-sol e zero preocupação.", fam: "praia", mods: [a("fullHp", 1), a("tea", 1)] },

  // ── Escola ──
  dedo: { name: "Dedo na Cara", quip: "Eu avisei. Eu avisei. EU AVISEI.", fam: "escola", mods: [a("mark", 1), a("damage", 0.2)] },
  detetive: { name: "Chapéu de Detetive", quip: "O culpado é sempre o mordomo. Ou o gato.", fam: "escola", mods: [a("reveal", 1), a("crit", 0.08)] },
  meditacao: { name: "Almofada de Meditação", quip: "Respire. Bala não é problema seu.", fam: "escola", mods: [a("slowBullets", 1), a("iframes", 6)] },
  rotina: { name: "Rotina de Academia", quip: "Segunda-feira. De novo. Sempre segunda.", fam: "escola", mods: [a("growth", 1), a("fireDelay", -1)] },
  dadoRPG: { name: "Dado de 20 Lados", quip: "Crítico? Falha crítica? Mestre decide.", fam: "escola", mods: [a("chaosShot", 1), a("luck", 1)] },
  caleidoscopio: { name: "Caleidoscópio", quip: "Cada tiro uma cor. Cada cor um problema.", fam: "escola", mods: [a("rainbow", 1)] },
});
