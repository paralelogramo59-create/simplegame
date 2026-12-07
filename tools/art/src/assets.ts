import { NEW_ITEM_ICONS } from './itemIcons.ts';

/**
 * What gets redrawn. A strip asset is one animation (or one frame): its original 0x72 frames
 * go to Codex as the content reference, and the redrawn strip comes back as one image.
 */
export interface Asset {
  id: string;
  /** Frame names of the redrawn art, in order (for most assets also the original 0x72 names). */
  frames: string[];
  /** New sprites: the original 0x72 frames the redraw starts from, when the names differ. */
  source?: string[];
  /** Tiles: what the redrawn set is themed as (a new phase), colours and materials replacing the originals'. */
  theme?: string;
  /** New sprites: original frames whose size and feet row the result is fitted to (a big boss from a small sprite). */
  like?: string[];
  /** What the original shows, for the prompt (the model also sees it). */
  subject: string;
  /**
   * Tiles: separate pieces, each fitted exactly to its original's place, no outline, seamless.
   * Icons: new objects drawn from descriptions (no original), each fitted into a square.
   */
  kind?: 'tiles' | 'icons';
  /** Icons: what each one shows, in frame order. */
  icons?: string[];
  /** Icons: the square size in texels (items 64, shots 28). */
  size?: number;
  /** Texels per original pixel (4; the door is drawn stretched to one tile, so 2). */
  scale?: number;
}

const anim = (prefix: string) => [0, 1, 2, 3].map((i) => `${prefix}${i}`);

/** A hero's idle (4), run (4) and hit (1) frames in one strip, so all three come out as the same character. */
const hero = (who: string) => [...anim(`${who}_idle_anim_f`), ...anim(`${who}_run_anim_f`), `${who}_hit_anim_f0`];

/** Frames of one of the new monsters: m_<kind>_f0 to f3. */
export const monsterFrames = (kind: string) => [0, 1, 2, 3].map((i) => `m_${kind}_f${i}`);

const mon = (kind: string, source: string[], subject: string, like?: string[]): Asset =>
  ({ id: `m-${kind}`, frames: monsterFrames(kind), source, subject, ...(like ? { like } : {}) });
const BIG = anim('big_demon_run_anim_f');

const ROOM_FLOORS = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `floor_${i}`);
const ROOM_WALLS = ['wall_mid', 'wall_top_mid', 'wall_left', 'wall_right', 'wall_edge_left', 'wall_edge_right'];
const FLOORS_SUBJECT = 'dungeon floor tiles: the first tile is the plain floor that repeats all over every room, so keep it plain and even, with no big marks that would show as a repeating pattern; each of the others is the same floor with one small detail (a crack, a stain, some rubble)';
const WALLS_SUBJECT = 'dungeon wall pieces: the brick wall front, the top edge of the wall, the left end and the right end of the wall, and the thin left and right side edges; these pieces repeat along every wall, so keep them plain bricks with no unique marks that would repeat in a pattern';

/** One themed set per new phase: floors, walls and the pit, named p<phase>_<original name>. */
const phaseAssets = (phase: number, theme: string, pit: string): Asset[] => [
  { id: `p${phase}-floors`, kind: 'tiles', frames: ROOM_FLOORS.map((n) => `p${phase}_${n}`), source: ROOM_FLOORS, subject: FLOORS_SUBJECT, theme },
  { id: `p${phase}-walls`, kind: 'tiles', frames: ROOM_WALLS.map((n) => `p${phase}_${n}`), source: ROOM_WALLS, subject: WALLS_SUBJECT, theme },
  { id: `p${phase}-pit`, kind: 'tiles', frames: [`p${phase}_hole`], source: ['hole'], subject: 'a dark round hole in the stone floor', theme: pit },
];

/** Phase 2 (Esgoto) and phase 3 (Fornalha): the room look, redrawn by Codex. */
export const PHASE_ASSETS: Asset[] = [
  ...phaseAssets(2, 'a wet green-grey sewer: damp stone slabs and bricks with slimy moss, green streaks and murky green water stains', 'a round pond of murky dark-green sewage water with little ripples, set in a floor of the same green-grey slimy mossy sewer stone as the rest of the room (the whole square is green-grey stone, no brown anywhere), with a rim of wet green-grey stone'),
  ...phaseAssets(4, 'a haunted library: dark blue-purple wooden floorboards and stone, walls like tall bookshelves full of old crooked books, dusty purple rugs and cobwebs', 'a round pit of swirling black ink with a few floating torn pages, set in a floor of the same dark blue-purple library wood as the rest of the room (the whole square is dark blue-purple wood, no grey anywhere), with a rim of dark wood'),
  ...phaseAssets(3, 'a furnace: scorched dark red-black stone slabs and bricks, cracked, with thin glowing orange ember cracks and soot', 'a round pool of glowing bright orange lava, set in a floor of the same scorched dark red-black stone as the rest of the room (the whole square is dark red-black stone, no grey anywhere), with a rim of scorched dark red-black stone'),
];

/** The title screen: the doors, the logo banner, a button frame and the icons. */
export const MENU_ASSETS: Asset[] = [
  {
    id: 'menu-door', kind: 'icons', size: 256, subject: 'title screen pieces', frames: ['menu_door'],
    icons: ['a pair of heavy arched wooden dungeon double doors with dark iron bands, studs and one big iron ring handle, set in a thick grey stone arch with mossy stones, seen straight from the front, filling its square'],
  },
  {
    id: 'menu-banner', kind: 'icons', size: 256, subject: 'title screen pieces', frames: ['menu_banner'],
    icons: ['a long hanging torn dark-red cloth banner with a rope and two iron hooks at the top corners, completely empty with no text or symbols, much wider than tall'],
  },
  {
    id: 'menu-panel', kind: 'icons', size: 64, subject: 'title screen pieces', frames: ['menu_panel'],
    icons: ['a small empty rectangular stone slab panel: a dark purple inside and a thick chiseled grey stone frame with a little moss at the corners, no text, a frame for a button, almost square and filling its square'],
  },
  {
    id: 'menu-icons', kind: 'icons', size: 64, subject: 'small title screen icons', frames: ['menu_swords', 'menu_skull', 'menu_sound', 'menu_music', 'menu_full', 'menu_torch'],
    icons: [
      'two crossed steel swords with orange hilts',
      'a cream-coloured skull',
      'a speaker with two sound waves, in pale yellow',
      'a musical eighth note, in pale yellow',
      'four arrows pointing to the corners (a fullscreen icon), in pale yellow',
      'a wall torch with an orange flame on a dark iron bracket',
    ],
  },
];

/** The nine new enemies and three new bosses, each redrawn from a sprite the game did not use. */
export const MONSTER_ASSETS: Asset[] = [
  mon('slug', anim('slug_anim_f'), 'a fat slimy slug creature with a shell-less glistening body and two eye stalks, leaving a wet trail'),
  mon('tinySlug', anim('tiny_slug_anim_f'), 'a tiny squirming slug with two small eye stalks'),
  mon('mud', anim('muddy_anim_f'), 'a living heap of brown mud with two angry eyes, dripping'),
  mon('drowned', ['zombie_anim_f10', 'zombie_anim_f1', 'zombie_anim_f2', 'zombie_anim_f3'], 'a bloated waterlogged zombie head with seaweed and a gaping mouth'),
  mon('brute', anim('orc_warrior_run_anim_f'), 'a heavy orc warrior with a big round shield on its front and a small horned helmet'),
  mon('shaman', anim('orc_shaman_run_anim_f'), 'a thin orc shaman in a hooded robe holding a glowing staff with a skull on top'),
  mon('chort', anim('chort_run_anim_f'), 'a small red horned devil with a pointy tail and a cheeky grin'),
  mon('wogol', anim('wogol_run_anim_f'), 'a hunched hairy beast with long arms, claws and glowing eyes'),
  mon('doc', anim('doc_run_anim_f'), 'a plague doctor with a long bird-beak mask, dark hat and a bag of flasks'),
  mon('necroBoss', anim('necromancer_anim_f'), 'a boss: a huge hooded necromancer in a dark purple robe with a white one-eyed mask, floating skulls around it, twice the size of a normal enemy', BIG),
  mon('queenSlug', anim('slug_anim_f'), 'a boss: an enormous slug queen with a crown of bones on her slimy body, oozing goo, twice the size of a normal enemy', BIG),
  mon('chortBoss', anim('chort_run_anim_f'), 'a boss: a gigantic red horned devil with burning hooves and flames on its back, twice the size of a normal enemy', BIG),
  mon('kingBoss', anim('skelet_run_anim_f'), 'the final boss: a gigantic armored skeleton king, a bone-white skull face with glowing red eyes under a tall golden crown, dark iron shoulder plates, a ragged dark purple cape and a jagged black scepter, much bigger and more menacing than a normal skeleton, twice the size of a normal enemy', BIG),
  mon('escriba', anim('wizzard_f_run_anim_f'), 'a small ghostly scribe in a faded purple robe holding a dripping inkwell and a long feather quill, ink stains on its face'),
  mon('traca', anim('goblin_run_anim_f'), 'a living book with a leather cover, two tiny legs, a snapping page-mouth with paper teeth and a bookmark tongue'),
  mon('ratKing', anim('dwarf_m_run_anim_f'), 'a boss: a gigantic grey rat king with a tiny bent crown, a fat scarred body, long yellow teeth and a pink tail, twice the size of a normal enemy', BIG),
  mon('crocodilo', anim('lizard_m_run_anim_f'), 'a boss: a gigantic green sewer crocodile standing up, with a huge toothy snout, yellow glowing eyes and slimy scales, twice the size of a normal enemy', BIG),
  mon('forjador', anim('masked_orc_run_anim_f'), 'a boss: a gigantic charred demonic blacksmith with a glowing red-hot hammer, a leather apron, soot and orange ember cracks, twice the size of a normal enemy', BIG),
  mon('bibliotecario', anim('knight_m_run_anim_f'), 'a boss: a gigantic undead librarian in a long dark coat, glowing round spectacles, a pale bony face and a stack of heavy books in its arms, twice the size of a normal enemy', BIG),
  mon('golemLivros', anim('orc_warrior_run_anim_f'), 'a boss: a gigantic golem made of stacked old books held by glowing blue runes, with two red eyes between the pages, twice the size of a normal enemy', BIG),
];

export const ASSETS: Asset[] = [
  { id: 'masked_orc_run', frames: anim('masked_orc_run_anim_f'), subject: 'a hunched creature in a green hood wearing a white skull mask, maroon and brown legs' },
  { id: 'elf_f', frames: hero('elf_f'), subject: 'the player hero: a small elf girl with long blonde hair tied with a red bow, blue eyes and a green dress; keep the original proportions: the face clearly visible under the hair, a small body in the green dress and two little feet under it that move in the run frames; idle frames, then run frames, then one hurt frame' },
  { id: 'knight_m', frames: hero('knight_m'), subject: 'the rival hero: a small knight in light-blue plate armor, closed helmet with a visor slit and an orange plume; idle frames, then run frames, then one hurt frame' },
  { id: 'swampy', frames: anim('swampy_anim_f'), subject: 'a green slime creature with a skull-like face oozing out of a dark teal swampy mound' },
  { id: 'imp_run', frames: anim('imp_run_anim_f'), subject: 'a tiny red horned imp, mostly a head with white eyes and little feet' },
  { id: 'necromancer', frames: anim('necromancer_anim_f'), subject: 'a hooded necromancer in a dark purple robe whose face is a white mask with one eye' },
  { id: 'goblin_run', frames: anim('goblin_run_anim_f'), subject: 'a tiny dark-green hooded goblin with white eyes' },
  { id: 'skelet_run', frames: anim('skelet_run_anim_f'), subject: 'a small skeleton with a big skull' },
  { id: 'tiny_zombie_run', frames: anim('tiny_zombie_run_anim_f'), subject: 'a tiny pale zombie head with dark eyes and a green-stained mouth' },
  { id: 'pumpkin_dude_run', frames: anim('pumpkin_dude_run_anim_f'), subject: 'a creature with a carved jack-o-lantern pumpkin head and a brown body' },
  { id: 'big_demon_run', frames: anim('big_demon_run_anim_f'), subject: 'a boss: a big red demon with many toothy mouths, dark spikes and white eyes' },
  { id: 'ogre_run', frames: anim('ogre_run_anim_f'), subject: 'a boss: a big green ogre with white tusks, a dark green face and a red-brown loincloth' },
  { id: 'big_zombie_run', frames: anim('big_zombie_run_anim_f'), subject: 'a boss: a big blocky grey-tan zombie with a patch of green hair and dark eyes' },
  {
    id: 'floors', kind: 'tiles', frames: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `floor_${i}`),
    subject: 'dungeon floor tiles: dark brown-grey stone slabs; the first tile is the plain floor that repeats all over every room, so keep it plain and even, with no moss, bones, holes or big marks that would show as a repeating pattern; each of the others is the same floor with one small detail (a crack, a stain, a bone, some rubble, a little moss)',
  },
  {
    id: 'walls', kind: 'tiles', frames: ['wall_mid', 'wall_top_mid', 'wall_left', 'wall_right', 'wall_edge_left', 'wall_edge_right'],
    subject: 'dungeon wall pieces: the brick wall front, the top edge of the wall, the left end and the right end of the wall, and the thin left and right side edges; these pieces repeat along every wall, so keep them plain grimy bricks with no skulls, bones or unique marks that would repeat in a pattern',
  },
  {
    id: 'wall_decor', kind: 'tiles', frames: ['wall_hole_1', 'wall_hole_2', 'wall_banner_green', 'wall_banner_red', 'floor_ladder'],
    subject: 'a brick wall with a small hole, a brick wall with a bigger hole, a brick wall with a green banner, a brick wall with a red banner, and a ladder going down through a hole in the stone floor',
  },
  { id: 'door', kind: 'tiles', scale: 2, frames: ['doors_leaf_closed'], subject: 'a closed wooden dungeon door with iron bands and studs, seen from the front' },
  { id: 'chest', frames: anim('chest_full_open_anim_f').slice(0, 3), subject: 'a wooden treasure chest with iron bands opening: closed, the lid lifting, open with a golden glow inside' },
  {
    id: 'button', kind: 'tiles', frames: ['button_red_up', 'button_red_down'],
    subject: 'a grey stone floor plate with a big glossy red round pressure button in its middle: first the button raised and shiny, then the same plate with the button pressed flat and darker',
  },
  { id: 'crate', frames: ['crate'], subject: 'a wooden dungeon crate with dark iron corner bands, standing on the floor' },
  {
    id: 'floor-traps', kind: 'tiles', frames: ['hole', ...anim('floor_spikes_anim_f')],
    subject: 'a dark round hole in the stone floor; then four frames of a floor spike trap on stone: small holes, spikes starting to rise, spikes half up, sharp metal spikes fully up',
  },
  {
    id: 'hearts', kind: 'tiles', frames: ['ui_heart_full', 'ui_heart_half', 'ui_heart_empty'],
    subject: 'health hearts for the screen: a full heart filled with bright saturated red, a half heart (left half bright red, right half empty), and an empty heart (only the outline, dark inside); keep the light outline and the bright red of the originals so full, half and empty are easy to tell apart at a glance; a little grime is fine but no dark muddy red',
  },
];

const item = (id: string) => `item_${id}`;
const shot = (look: string) => `shot_${look}`;

/** The new item icons (64x64) and shot looks (28x28): gross-funny Brazilian everyday objects. */
export const ICON_ASSETS: Asset[] = [
  {
    id: 'items-1', kind: 'icons', size: 64, subject: 'game item icons', frames: ['cafe', 'bota', 'luneta', 'pimenta', 'coracao', 'estilingue'].map(item),
    icons: [
      'an old dirty striped sock used as a coffee filter, dripping brown coffee into a chipped enamel mug',
      'a worn rubber flip-flop sandal with little rocket flames shooting from its heel',
      'binoculars made of two thick green glass bottle bottoms tied together with tape',
      'a small bottle of red hot sauce with a stained blank label, mold spots and red sauce oozing from the cap',
      'a small glossy red chicken heart with a little bandage on it',
      'a wooden Y-shaped slingshot with a rubber band and a pebble in the pouch',
    ],
  },
  {
    id: 'items-2', kind: 'icons', size: 64, subject: 'game item icons', frames: ['trevo', 'agulha', 'bigorna', 'lupa', 'ricochete', 'teleguiado'].map(item),
    icons: [
      'a bunch of rotten green-brown grapes with two flies buzzing around',
      'a small baby tooth with a drop of blood at the root',
      'an orange clay brick with round holes in its side, chipped at a corner',
      'a big glass marble with a colorful swirl inside',
      'a wad of pink chewed bubble gum with tooth marks and a stretchy strand',
      'a glass eyeball with a green iris and red veins',
    ],
  },
  {
    id: 'items-3', kind: 'icons', size: 64, subject: 'game item icons', frames: ['escudo', 'vampiro', 'martelo', 'arco', 'pocaoAzul', 'pocaoVerde'].map(item),
    icons: [
      'a dented aluminum cooking-pot lid with a black handle on top',
      'cheap plastic vampire fang dentures, a bit grimy',
      'a heavy sledgehammer with a cement-stained wooden handle',
      'a metal barbecue skewer with three grilled meat chunks',
      'a dented energy drink can with a big lightning bolt, no text or brand',
      'a round aluminum lunchbox, lid half open, rice and beans inside, a little steam',
    ],
  },
  {
    id: 'items-4', kind: 'icons', size: 64, subject: 'game item icons', frames: ['laser', 'raio', 'bomba', 'bumerangue', 'botijao', 'lencol'].map(item),
    icons: [
      'a cheap black plastic laser pointer from a street vendor, shining a red dot',
      'a fat battery for a TV remote control with little blue sparks',
      'a bundle of red festival firecrackers tied together with a lit sparking fuse',
      'a worn blue-and-white rubber flip-flop sandal, the classic slipper a mother throws',
      'an orange household gas cylinder with a dented side and a brass valve on top',
      'a small white bedsheet ghost with two black eye holes, a little dirty at the hem',
    ],
  },
  {
    id: 'items-5', kind: 'icons', size: 64, subject: 'game item icons', frames: ['estilhaco', 'cebola', 'boldo', 'coroa', 'estrela', 'relogio'].map(item),
    icons: [
      'a jagged shard of broken window glass with a bright cyan glint and a sharp point',
      'a dry brown onion with its papery skin peeling off and one green sprout, a little teary',
      'a steaming white mug of green herbal tea with a floating boldo leaf',
      'a crown made of a crushed tin can with a pull tab, rough edges and a tiny red bottle-cap jewel, golden glow',
      'a small shooting star with a bright yellow head and a streaking tail, golden glow',
      'a cracked old wall clock stuck on midnight, with a pink glow around it',
    ],
  },

  ...Array.from({ length: Math.ceil(NEW_ITEM_ICONS.length / 6) }, (_, i): Asset => {
    const chunk = NEW_ITEM_ICONS.slice(i * 6, i * 6 + 6);
    return { id: `items-${6 + i}`, kind: 'icons', size: 64, subject: 'game item icons', frames: chunk.map(([id]) => item(id)), icons: chunk.map(([, d]) => d) };
  }),

  {
    id: 'shots-3', kind: 'icons', size: 28, subject: 'tiny flying projectile sprites seen from above', frames: ['firecracker', 'slipper', 'ghost'].map(shot),
    icons: [
      'a small red firecracker with a sparking fuse, pointing to the right',
      'a small blue-and-white flip-flop sandal flying, pointing to the right',
      'a tiny white bedsheet ghost',
    ],
  },
  {
    id: 'shots-1', kind: 'icons', size: 28, subject: 'tiny flying projectile sprites seen from above', frames: ['default', 'enemy', 'sauce', 'pebble', 'grape', 'tooth'].map(shot),
    icons: [
      'a warm orange glowing magic orb',
      'a purple slimy glob of goo',
      'a drop of red hot sauce',
      'a small grey pebble',
      'a single rotten green-brown grape (not purple)',
      'a small white tooth flying, pointing to the right',
    ],
  },
  {
    id: 'shots-2', kind: 'icons', size: 28, subject: 'tiny flying projectile sprites seen from above', frames: ['brick', 'marble', 'gum', 'eye', 'skewer'].map(shot),
    icons: [
      'a chunk of orange clay brick',
      'a glass marble with a blue swirl',
      'a pink wad of chewed gum',
      'a glass eyeball with a green iris looking to the right',
      'a short metal skewer with one meat chunk, pointing to the right',
    ],
  },
];

/** New floor obstacles with no 0x72 original, one tile each (64x64). */
export const BLOCK_ASSETS: Asset[] = [
  {
    id: 'rock', kind: 'icons', size: 64, subject: 'dungeon floor obstacles seen from the front, each filling its square', frames: ['rock'],
    icons: ['a big grey dungeon boulder with cracks and a little moss'],
  },
  {
    id: 'dart-trap', kind: 'icons', size: 64, subject: 'dungeon trap blocks seen from the front, each filling its square', frames: ['dart_trap'],
    icons: ['a grey stone block carved as a grim gargoyle face whose open mouth is a dark round hole'],
  },
  {
    id: 'dart', kind: 'icons', size: 28, subject: 'tiny flying projectile sprites seen from above', frames: ['shot_dart'],
    icons: ['a small wooden dart with a sharp metal tip and red feathers, pointing to the right'],
  },
  {
    id: 'blocks-3', kind: 'icons', size: 64, subject: 'dungeon room pieces seen from the front, each filling its square', frames: ['crack', 'hatch', 'altar', 'stall'],
    icons: [
      'a big grey dungeon boulder split by a bright glowing white crack, a little loose gravel at its base',
      'a round wooden trapdoor hatch lying flat in a stone floor, with an iron ring handle and iron bands, seen from above',
      'a dark stone sacrificial altar with a red-stained bowl on top and a small skull, grim',
      'a small wooden market table with a striped red awning and a few coins on it, seen from the front',
    ],
  },
  {
    id: 'debris', kind: 'icons', size: 64, subject: 'debris lying on a dungeon floor', frames: ['crate_broken'],
    icons: ['a few broken wooden planks and splinters scattered flat on the ground, low and flat like a rug of wood scraps, nothing standing upright, no box shape'],
  },
];

/** The prompt for drawing new icons from descriptions (the style reference is the only image). */
export function iconPrompt(a: Asset): string {
  const list = (a.icons ?? []).map((d, i) => `(${i + 1}) ${d}`).join('; ');
  return [
    `The attached image is only a style reference. Use $imagegen to draw ${a.icons?.length} separate ${a.subject} for a gross-funny dark dungeon roguelike, in the art style of the attached image:`,
    'bold pixel art, every pixel a crisp hard-edged square, no anti-aliasing, no blur, chunky readable shapes, thick dark outline, 2 to 3 shade tones per color, grimy colors.',
    `Draw, left to right in one horizontal row with clear empty gaps between them, all about the same size: ${list}.`,
    'Each one must read clearly when shown very small. Background fully transparent. No text, letters, logos or brands. No borders or frame lines.',
    'Do not write any files; reply with the generated image path only.',
  ].join(' ');
}

/** The prompt for redrawing tiles and other static pieces. */
export function tilePrompt(a: Asset): string {
  const n = a.frames.length;
  return [
    `The first attached image shows ${n === 1 ? 'one pixel-art game piece' : `${n} separate pixel-art game pieces`} (${a.subject})${n === 1 ? '' : ', left to right'}, on a grey background.`,
    'The second attached image is only a style reference for the colors, the grime and the pixel detail.',
    `Use $imagegen with both images as references to redraw ${n === 1 ? 'it' : 'each piece'} in that grimy dark-dungeon style:`,
    `crisp hard-edged square pixels, no anti-aliasing, no blur, more detail inside (cracks, moss, stains, a bone or a skull where it fits), the same shapes, the same layout${a.theme ? '' : ' and the same color family as each original piece'}.`,
    'Keep the transparent parts of each piece transparent.',
    a.theme ? `Change their colours and materials to this theme (keep the same shapes and layout): ${a.theme}.` : '',
    'Floor and wall pieces must tile seamlessly: no outline or border around them, their edges continue into the next tile.',
    n === 1 ? '' : `Keep the ${n} pieces in one horizontal row, in the same order, with clear empty gaps between them.`,
    'Background fully transparent. No text, no frame lines.',
    'Do not write any files; reply with the generated image path only.',
  ].filter(Boolean).join(' ');
}

export function assetById(id: string): Asset {
  const all = [...ASSETS, ...ICON_ASSETS, ...BLOCK_ASSETS, ...MONSTER_ASSETS, ...PHASE_ASSETS, ...MENU_ASSETS];
  const a = all.find((x) => x.id === id);
  if (!a) throw new Error(`no asset ${id}; known: ${all.map((x) => x.id).join(', ')}`);
  return a;
}

/** The prompt for redrawing a strip (the wording that produced the approved orc). */
export function stripPrompt(a: Asset): string {
  const n = a.frames.length;
  const what = n === 1 ? 'a single pixel-art game sprite' : `a ${n}-frame animation strip of a small pixel-art game sprite`;
  const keep = n === 1
    ? 'Keep exactly: the same character design and colors, the same pose and silhouette, facing right.'
    : `Keep exactly: the same character design and colors, the same pose and silhouette in each frame, facing right, the same frame order, and the same layout: ${n} frames in one horizontal row, equally spaced, all the same size, standing on the same ground line.`;
  return [
    `The first attached image is ${what} (${a.subject})${n === 1 ? '' : ', frames left to right'}.`,
    'The second attached image is only a style reference.',
    `Use $imagegen with both images as references to redraw the first image as a new ${n === 1 ? 'sprite' : `${n}-frame animation strip`} in the art style of the second image:`,
    'bold pixel art, every pixel a crisp hard-edged square, chunky shapes, thick dark outline, 2 to 3 shade tones per color, grimy colors, more menacing and grotesque, not cute.',
    keep,
    `Add detail inside the shapes, but do not change the ${n === 1 ? 'pose' : 'poses'}.`,
    'Background fully transparent. No text, no borders, no frame lines.',
    'Do not write any files; reply with the generated image path only.',
  ].join(' ');
}
