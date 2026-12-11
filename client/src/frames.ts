import { ITEMS, type BlockKind, type EnemyKind, type ItemId } from '@simplegame/shared';

/**
 * Atlas frame names (no Phaser here, so tests and the art tools can read them). The names
 * are those of the original 0x72 DungeonTileset II; the redrawn atlas keeps them, at 4
 * texels per world pixel (see art.ts).
 */

/** Hero animations: frame-name prefixes, frames f0 to f3. */
export const HERO_ANIMS = {
  playerIdle: 'elf_f_idle_anim_f',
  playerRun: 'elf_f_run_anim_f',
  rivalIdle: 'knight_m_idle_anim_f',
  rivalRun: 'knight_m_run_anim_f',
} as const;

/** One looping animation per enemy kind: frame-name prefix (f0 to f3) and frame rate. */
export const ENEMY_ANIMS: Record<EnemyKind, [prefix: string, frameRate: number]> = {
  chaser: ['swampy_anim_f', 8],
  bat: ['imp_run_anim_f', 12],
  shooter: ['necromancer_anim_f', 6],
  charger: ['goblin_run_anim_f', 10],
  skeleton: ['skelet_run_anim_f', 8],
  tinyZombie: ['tiny_zombie_run_anim_f', 12],
  orc: ['masked_orc_run_anim_f', 8],
  pumpkin: ['pumpkin_dude_run_anim_f', 8],
  demon: ['big_demon_run_anim_f', 8],
  ogre: ['ogre_run_anim_f', 8],
  bigZombie: ['big_zombie_run_anim_f', 8],
  slug: ['m_slug_f', 6],
  tinySlug: ['m_tinySlug_f', 12],
  drowned: ['m_drowned_f', 8],
  brute: ['m_brute_f', 8],
  mud: ['m_mud_f', 6],
  shaman: ['m_shaman_f', 8],
  chort: ['m_chort_f', 10],
  wogol: ['m_wogol_f', 10],
  doc: ['m_doc_f', 8],
  necroBoss: ['m_necroBoss_f', 6],
  queenSlug: ['m_queenSlug_f', 6],
  chortBoss: ['m_chortBoss_f', 8],
  kingBoss: ['m_kingBoss_f', 6],
  escriba: ['m_escriba_f', 8],
  traca: ['m_traca_f', 12],
  ratKing: ['m_ratKing_f', 8],
  crocodilo: ['m_crocodilo_f', 8],
  forjador: ['m_forjador_f', 8],
  bibliotecario: ['m_bibliotecario_f', 6],
  golemLivros: ['m_golemLivros_f', 6],
};

/** The new monsters' frames (m_<kind>_f0 to f3) and their size in world px (4 texels each in the atlas). */
export const MONSTER_SIZE: Record<string, [number, number]> = {
  slug: [16, 23], tinySlug: [16, 16], drowned: [16, 16], brute: [16, 23], mud: [16, 16], shaman: [16, 23],
  chort: [16, 23], wogol: [16, 23], doc: [16, 23], necroBoss: [32, 36], queenSlug: [32, 36], chortBoss: [32, 36], kingBoss: [32, 36],
  escriba: [16, 28], traca: [16, 16], ratKing: [32, 36], crocodilo: [32, 36], forjador: [32, 36], bibliotecario: [32, 36], golemLivros: [32, 36],
};

export const FRAME = {
  playerHit: 'elf_f_hit_anim_f0',
  rivalHit: 'knight_m_hit_anim_f0',
  heartFull: 'ui_heart_full',
  heartHalf: 'ui_heart_half',
  heartEmpty: 'ui_heart_empty',
  exit: 'floor_ladder',
  doorClosed: 'doors_leaf_closed',
} as const;

/** Room tiles, walls and wall decorations (room.ts, backdrop.ts, arena.ts). */
export const TILE_FRAMES = [
  'floor_1', 'floor_2', 'floor_3', 'floor_4', 'floor_5', 'floor_6', 'floor_7', 'floor_8',
  'wall_mid', 'wall_top_mid', 'wall_left', 'wall_right', 'wall_edge_left', 'wall_edge_right',
  'wall_hole_1', 'wall_hole_2', 'wall_banner_green', 'wall_banner_red',
] as const;

/** Item icons, 64x64 texels (one tile). */
export const ITEM_FRAME = Object.fromEntries(
  (Object.keys(ITEMS) as ItemId[]).map((id) => [id, `item_${id}`]),
) as Record<ItemId, string>;

/** Shots, 28x28 texels (the 7-pixel orb). */
export const SHOT_FRAME = {
  default: 'shot_default',
  enemy: 'shot_enemy',
} as const;

const anim = (prefix: string) => [0, 1, 2, 3].map((i) => prefix + i);

/** The floor spike trap, from flat holes (f0) to fully up (f3). */
export const SPIKE_FRAMES = anim('floor_spikes_anim_f');

/** What each floor obstacle looks like. Spikes stand fully up; `tile_*` entries are procedural 16×16 textures (mapArt.ts). */
export const BLOCK_FRAME: Record<BlockKind, string> = {
  rock: 'rock',
  crate: 'crate',
  debris: 'crate_broken',
  pit: 'hole',
  spikes: SPIKE_FRAMES[3],
  turret: 'dart_trap',
  button: 'button_red_up',
  chest: 'chest_full_open_anim_f0',
  barrel: 'tile_barrel',
  water: 'tile_water',
  oil: 'tile_oil',
  web: 'tile_web',
  vent: 'tile_vent_0',
  rune: 'tile_rune',
  totem: 'tile_totem',
};

/** Procedural 16×16 world-pixel textures (drawn at scale 1 instead of from the 4× sprite atlas). */
export const isCustomTile = (frame: string): boolean => frame.startsWith('tile_');

/** A coin on the floor (0x72's first coin frame). */
export const COIN_FRAME = 'coin_anim_f0';

/** The challenge room's button once pressed. */
export const BUTTON_DOWN = 'button_red_down';
/** The challenge room's chest opening: closed, lid lifting, open. */
export const CHEST_OPEN = [0, 1, 2].map((i) => `chest_full_open_anim_f${i}`);

/** Every frame drawn at its own size: 4 times its original 0x72 size in the atlas. */
export const GAME_FRAMES: string[] = [
  ...Object.values(HERO_ANIMS).flatMap(anim),
  ...Object.values(ENEMY_ANIMS).filter(([prefix]) => !prefix.startsWith('m_')).flatMap(([prefix]) => anim(prefix)),
  FRAME.playerHit, FRAME.rivalHit, FRAME.heartFull, FRAME.heartHalf, FRAME.heartEmpty, FRAME.exit,
  ...TILE_FRAMES,
  BLOCK_FRAME.crate, BLOCK_FRAME.pit, ...SPIKE_FRAMES,
  BLOCK_FRAME.button, BUTTON_DOWN, ...CHEST_OPEN, COIN_FRAME,
];
