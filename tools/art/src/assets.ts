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
];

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
