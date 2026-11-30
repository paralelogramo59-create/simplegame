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

export const ASSETS: Asset[] = [
  { id: 'masked_orc_run', frames: anim('masked_orc_run_anim_f'), subject: 'a hunched creature in a green hood wearing a white skull mask, maroon and brown legs' },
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
