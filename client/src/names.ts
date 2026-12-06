import type { EnemyKind } from '@simplegame/shared';

/** What each boss is called on its name card. */
export const BOSS_NAME: Partial<Record<EnemyKind, string>> = {
  demon: 'Demônio',
  ogre: 'Ogro',
  bigZombie: 'Zumbi Gigante',
  necroBoss: 'Necromante Supremo',
  queenSlug: 'Rainha Lesma',
  chortBoss: 'Capetão',
  kingBoss: 'Rei da Masmorra',
  ratKing: 'Rei Rato',
  crocodilo: 'Jacaré do Esgoto',
  forjador: 'Ferreiro Carbonizado',
  bibliotecario: 'Bibliotecário',
  golemLivros: 'Golem de Livros',
};

/** The enemy kind whose frame number of the wind-up/blink phase tells the player an attack is coming. */
export const WINDUP_PHASE: Partial<Record<EnemyKind, number>> = {
  charger: 1, ogre: 1, drowned: 1, wogol: 1, shaman: 1, necroBoss: 1, queenSlug: 1, chortBoss: 4, crocodilo: 1, forjador: 1,
};
