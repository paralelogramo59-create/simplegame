/**
 * What gets redrawn. A strip asset is one animation (or one frame): its original 0x72 frames
 * go to Codex as the content reference, and the redrawn strip comes back as one image.
 */
export interface Asset {
  id: string;
  /** Original frame names, in order; the redrawn frames keep these names. */
  frames: string[];
  /** What the original shows, for the prompt (the model also sees it). */
  subject: string;
  /** Tiles: separate pieces, each fitted exactly to its original's place, no outline, seamless. */
  kind?: 'tiles';
  /** Texels per original pixel (4; the door is drawn stretched to one tile, so 2). */
  scale?: number;
}

const anim = (prefix: string) => [0, 1, 2, 3].map((i) => `${prefix}${i}`);

/** A hero's idle (4), run (4) and hit (1) frames in one strip, so all three come out as the same character. */
const hero = (who: string) => [...anim(`${who}_idle_anim_f`), ...anim(`${who}_run_anim_f`), `${who}_hit_anim_f0`];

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
  {
    id: 'hearts', kind: 'tiles', frames: ['ui_heart_full', 'ui_heart_half', 'ui_heart_empty'],
    subject: 'health hearts for the screen: a full heart filled with bright saturated red, a half heart (left half bright red, right half empty), and an empty heart (only the outline, dark inside); keep the light outline and the bright red of the originals so full, half and empty are easy to tell apart at a glance; a little grime is fine but no dark muddy red',
  },
];

/** The prompt for redrawing tiles and other static pieces. */
export function tilePrompt(a: Asset): string {
  const n = a.frames.length;
  return [
    `The first attached image shows ${n === 1 ? 'one pixel-art game piece' : `${n} separate pixel-art game pieces`} (${a.subject})${n === 1 ? '' : ', left to right'}, on a grey background.`,
    'The second attached image is only a style reference for the colors, the grime and the pixel detail.',
    `Use $imagegen with both images as references to redraw ${n === 1 ? 'it' : 'each piece'} in that grimy dark-dungeon style:`,
    'crisp hard-edged square pixels, no anti-aliasing, no blur, more detail inside (cracks, moss, stains, a bone or a skull where it fits), the same shapes, the same layout and the same color family as each original piece.',
    'Keep the transparent parts of each piece transparent.',
    'Floor and wall pieces must tile seamlessly: no outline or border around them, their edges continue into the next tile.',
    n === 1 ? '' : `Keep the ${n} pieces in one horizontal row, in the same order, with clear empty gaps between them.`,
    'Background fully transparent. No text, no frame lines.',
    'Do not write any files; reply with the generated image path only.',
  ].filter(Boolean).join(' ');
}

export function assetById(id: string): Asset {
  const a = ASSETS.find((x) => x.id === id);
  if (!a) throw new Error(`no asset ${id}; known: ${ASSETS.map((x) => x.id).join(', ')}`);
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
