# Art Remake Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every sprite redrawn in the approved style D, faithful to the 0x72 originals with their frame animations, at 4 texels per world pixel; the 18 items renamed with personality; shots that change look per item, with a purple danger outline on every shot that can hurt you.

**Architecture:** A small Node pipeline (`tools/art`) builds reference strips from the original frames, asks Codex (`codex exec`, `$imagegen`) to redraw them, slices/scales/stabilises the result into frames exactly 4× the original frame size, and packs `art/frames/*.png` into one atlas with the old frame names. The client draws every atlas object at scale 1/4, so world sizes and hitboxes never change.

**Tech Stack:** TypeScript, Vitest, tsx, pngjs, gifenc, Phaser 4, Codex CLI 0.172 (ChatGPT Plus login).

**Spec:** `docs/superpowers/specs/2026-11-30-art-remake-design.md`

## Global Constraints

- Style D (`art/reference/approved-orc-run.png` is the style reference for every generation); pixel art only; faithful to the original design; less cute, grosser, funny.
- One generation per animation strip; original frames ×16 nearest on #8a8a8a as the content reference.
- 4 texels per world pixel; every frame exactly 4× its original frame size; feet where the original's feet are; hard alpha at 50 % coverage.
- Same frame names as the 0x72 atlas; new names only for `item_<id>` (64×64) and `shot_<look>` (28×28).
- Allowed fixes are scripts only (alignment, stabilising); no hand painting, no runtime code animation; boiling after 3 re-rolls + stabilise → stop and show the owner.
- Player-facing text pt-BR. No protocol change (item ids unchanged).
- Codex on the owner's Plus plan only; image limit hit → wait; never pay.
- Raw generations in git-ignored `art/raw/`; committed: `art/reference/`, `art/frames/`, `art/source/0x72/`, the atlas.
- Nothing is pushed to `main` before the owner's review.

## Review Focus

1. A redrawn sprite whose world size or feet position differs from today (players dodge by the sprite) — Task 2 atlas contract test + Task 1 `fitFrames` feet test.
2. Shots that can hurt you without the purple outline (floor enemies, rival in a duel, computer in solo) — Task 4 browser check in all three scenes.
3. Item names too long for the phone screen (pickup label, item choice, end screen, duel results at 844×390) — Task 3 browser check.
4. Tile seams visible in a room (floor and wall repeats) — Task 7 screenshot check.
5. An atlas too big for low-end Android GPUs — Task 2 test: atlas ≤ 2048×2048.

---

### Task 1: The art pipeline

**Files:** Create `tools/art/package.json` (workspace `@simplegame/art-tools`, devDeps pngjs, @types/pngjs, gifenc, vitest, tsx), `tools/art/src/png.ts`, `slice.ts`, `fit.ts`, `stabilize.ts`, `pack.ts`; Test `tools/art/test/pipeline.test.ts`; Modify root `package.json` (workspaces + `tools/art`), `.gitignore` (`art/raw/`).

**Interfaces (produces):**
- `interface Rgba { width: number; height: number; data: Uint8Array }`; `readPng(path): Rgba`, `writePng(path, img): void`, `blank(w, h): Rgba`.
- `interface Box { x0: number; y0: number; x1: number; y1: number }` (inclusive, visible pixels: alpha > 40).
- `sliceStrip(img: Rgba, minWidth = 20): Box[]` — frames left to right, split on fully empty columns; each box is that frame's visible bounds.
- `visibleBounds(frames: Rgba[]): Box` — union of visible pixels over frames of equal size.
- `fitFrames(img: Rgba, boxes: Box[], target: { width: number; height: number; visible: Box }): Rgba[]` — one common scale so the tallest box's height equals `visible` height (+1); each frame area-averaged (premultiplied), hard alpha at 50 %, bottom row of content on `visible.y1`, horizontally centred on the centre of `visible`; output `width×height`.
- `stabilize(newFrames: Rgba[], oldFrames: Rgba[], scale: number): Rgba[]` — for i ≥ 1, wherever `oldFrames[i]` equals `oldFrames[0]` (RGBA), the `scale×scale` block of `newFrames[0]` is copied into `newFrames[i]`.
- `packAtlas(frames: { name: string; img: Rgba }[], padding = 2, maxSize = 2048): { png: Rgba; json: AtlasJson }` — shelf packing sorted by height; Phaser hash JSON (`frames[name] = { frame, rotated: false, trimmed: false, spriteSourceSize, sourceSize }`, `meta: { image: 'atlas.png', size, scale: '1' }`); throws if it does not fit `maxSize`.

- [ ] Step 1: Tests (RED), with synthetic images: `sliceStrip` finds 4 boxes in a strip of 4 blobs separated by empty columns; `fitFrames` puts every frame's lowest opaque row on `visible.y1` and scales a box of height 100 to `visible` height 23×4; alpha is only 0 or 255; `stabilize` copies frame 0's block where the old frames are equal and leaves changed regions; `packAtlas` returns every name, no two rects overlap, rects match image sizes, throws over `maxSize`.
- [ ] Step 2–4: run FAIL (`npx vitest run --root tools/art`) → implement → PASS.
- [ ] Step 5: Commit `feat(art): pipeline to slice, fit, stabilise and pack sprites`.

### Task 2: The new atlas and drawing at 4 texels per world pixel

**Files:** Move `client/public/assets/0x72/*` → `art/source/0x72/`; Create `tools/art/src/cli.ts` (commands `seed`, `pack`), `client/src/art.ts`, `client/public/assets/art/atlas.png|json`, `client/public/assets/art/CREDITS.txt`; Modify `client/src/scenes/BootScene.ts` (load `assets/art/atlas.png|json`; `ITEM_FRAME` → `item_<id>`; bullets from `shot_default`/`shot_enemy` frames), every atlas creation site (`arena.ts`, `backdrop.ts`, `GameScene.ts`, `DuelScene.ts`, `SoloScene.ts`, `MenuScene.ts`); Test `client/test/atlas.test.ts`.

**Interfaces:**
- Produces `ART_SCALE = 4` and `artScale(worldScale = 1): number` (= worldScale / ART_SCALE) in `client/src/art.ts`; every atlas image/sprite gets `setScale(artScale(...))`; bullets `setScale(artScale(orbScale(radius)))` with 28×28 shot frames; `MenuScene`'s hero `artScale(4)`; `setDisplaySize` sites unchanged.
- `seed`: writes `art/frames/<name>.png` for every frame the game uses, from the 0x72 atlas scaled ×4 nearest; `item_<id>` = the old item frame ×4 centred on 64×64 (scaled down if larger); `shot_default`/`shot_enemy` = today's orbs ×4 on 28×28. `pack`: packs all `art/frames/*.png` into the client atlas.
- `GAME_FRAMES: string[]` exported from `BootScene.ts` — every old frame name the game draws at its own size (heroes, enemy anims f0–3, tiles, walls, hearts, ladder). The door (`doors_leaf_closed`) is drawn stretched to one tile with `setDisplaySize`, so it is not in this list: it is 64×64.

- [ ] Step 1: Test (RED) `client/test/atlas.test.ts`: every name in `GAME_FRAMES` exists in the new atlas with `w = 4 × old.w`, `h = 4 × old.h` (old from `art/source/0x72/dungeon.json`); `doors_leaf_closed` 64×64; `item_<id>` for all 18 ids at 64×64; `shot_default`, `shot_enemy` at 28×28; atlas `meta.size` ≤ 2048×2048 (Review Focus 1, 5).
- [ ] Step 2–4: FAIL → `seed` + `pack` + client changes → PASS; `npm run typecheck --workspaces`, `npm test --workspaces`.
- [ ] Step 5: Browser check: floor, solo duel and online duel screenshots before (main) and after look the same except items; record.
- [ ] Step 6: Commit `feat(client): one atlas at 4 texels per world pixel (old art, same look)`.

### Task 3: Items with personality

**Files:** Modify `shared/src/items.ts` (names and texts per the spec table), `client/test/match.test.ts` (`buildLine(['cafe','lupa'])` → `'Café Coado na Meia, Bola de Gude Gigante'`), texts that show item names (`GameScene` pickup label, item choice labels, floor end screen; `DuelScene`/`SoloScene` results) get a word-wrap width.

- [ ] Step 1: Test (RED): a shared test that every item's `name` and `text` equal the spec table; the updated `buildLine` expectation.
- [ ] Step 2–4: FAIL → rename → PASS.
- [ ] Step 5: Browser check at 844×390: the item room with the two longest names, the floor end screen with three items, the duel results — nothing runs off screen or overlaps (Review Focus 3).
- [ ] Step 6: Commit `feat: items with personality (names and texts)`.

### Task 4: Shot looks and the danger outline

**Files:** Create `client/src/shots.ts`; Modify `GameScene.ts`, `DuelScene.ts`, `SoloScene.ts` (bullet drawing); Test `client/test/shots.test.ts`.

**Interfaces (produces):**
- `type ShotLook = 'default' | 'enemy' | 'sauce' | 'pebble' | 'grape' | 'tooth' | 'brick' | 'marble' | 'gum' | 'eye' | 'skewer'`.
- `SHOT_LOOK: Partial<Record<ItemId, ShotLook>>` = pimenta→sauce, estilingue→pebble, trevo→grape, agulha→tooth, bigorna→brick, lupa→marble, ricochete→gum, teleguiado→eye, arco→skewer.
- `shotLook(items: readonly string[]): ShotLook` — the look of the last item in `items` that has one, else `'default'`.
- `rotates(look: ShotLook): boolean` — true for tooth and skewer.
- Frame for a look: `shot_<look>`. A rival (duel) or computer (solo) with no look shoots `shot_enemy`.
- Danger outline: under each dangerous bullet, a second image of the same frame, tint `0x9b59d0` (fill), scale × (1 + 2 / 7), alpha pulsing 0.55–1 with `sin(tick / 4)`; your own shots never get it.

- [ ] Step 1: Tests (RED): `shotLook([])` → default; `shotLook(['cafe','agulha'])` → tooth; `shotLook(['agulha','teleguiado'])` → eye (last wins); `shotLook(['agulha','cafe'])` → tooth; `rotates('tooth')` true, `rotates('grape')` false.
- [ ] Step 2–4: FAIL → implement + wire the three scenes (floor: player look from `floor.items`, enemy shots `shot_enemy` + outline; duel: each owner's look from their state `items`, rival `shot_enemy` when none, outline on the rival's; solo: same with the computer's build) → PASS.
- [ ] Step 5: Browser check (seed art): floor enemy shots outlined; duel and solo rival shots outlined, own shots not; with Dente de Leite your shots use `shot_tooth` and rotate (Review Focus 2).
- [ ] Step 6: Commit `feat(client): shots look like your items; dangerous shots get a purple outline`.

### Task 5: The generator, and the orc in the game

**Files:** Create `tools/art/src/assets.ts` (manifest), `tools/art/src/generate.ts`, `tools/art/src/sheet.ts` (contact sheet, before/after GIF); Modify `tools/art/src/cli.ts` (commands `ref`, `gen`, `process`, `sheet`, `gif`).

**Interfaces:**
- `interface Asset { id: string; frames: string[]; subject: string }` — `frames` are the old frame names in order (one strip = one asset; the hit frames are single-frame assets).
- `ref <id>` → `art/raw/<id>-ref.png` (frames ×16 on #8a8a8a, 32 px gaps). `gen <id>` → runs `codex exec --skip-git-repo-check --ephemeral -i <ref> -i art/reference/approved-orc-run.png` with the prompt below, copies the image Codex reports into `art/raw/<id>.png` (fails loudly if none). `process <id>` → `sliceStrip` (must find `frames.length` boxes) → `fitFrames` (target = old frame ×4, `visible` = old `visibleBounds` ×4) → `stabilize` → `art/frames/<name>.png`. `gif <id>` → before/after GIF in `art/raw/`.
- Prompt (fixed parts): "The first attached image is a {n}-frame animation strip of a small pixel-art game sprite ({subject}), frames left to right. The second attached image is only a style reference. Use $imagegen with both images as references to redraw the first image as a new {n}-frame animation strip in the art style of the second image: bold pixel art, every pixel a crisp hard-edged square, chunky shapes, thick dark outline, 2 to 3 shade tones per color, grimy colors, more menacing and grotesque, not cute. Keep exactly: the same character design and colors, the same pose and silhouette in each frame, facing right, the same frame order, and the same layout: {n} frames in one horizontal row, equally spaced, all the same size, standing on the same ground line. Add detail inside the shapes, but do not change the poses. Background fully transparent. No text, no borders, no frame lines. Do not write any files; reply with the generated image path only."

- [ ] Step 1: Process the approved orc strip (`art/reference/approved-orc-run.png` as `art/raw/masked_orc_run.png`) → frames → `pack`; contract test still PASS.
- [ ] Step 2: Browser check: a room with orcs running and charging; the orc's feet and size match the old one (screenshot side by side with main); record.
- [ ] Step 3: Commit `feat(art): generator and the redrawn orc in the game`.

### Task 6: Heroes, enemies and bosses

**Files:** `tools/art/src/assets.ts` (all character assets), `art/frames/*` (generated), the atlas.

Assets: `elf_f_idle`, `elf_f_run`, `elf_f_hit`, `knight_m_idle`, `knight_m_run`, `knight_m_hit`, `swampy`, `imp_run`, `necromancer`, `goblin_run`, `skelet_run`, `tiny_zombie_run`, `pumpkin_dude_run`, `big_demon_run`, `ogre_run`, `big_zombie_run` (prefixes as in `ENEMY_ANIMS` and `ANIM`).

- [ ] Step 1: For each asset: `ref` → `gen` → `process` → `gif`; look at the strip and the GIF; re-roll up to 3 times when it is not faithful or boils; then stop and ledger it for the owner.
- [ ] Step 2: `pack`; contract test PASS; browser check: floor with each enemy, each boss room, a duel; screenshots.
- [ ] Step 3: Commit `feat(art): heroes, enemies and bosses redrawn` (frames + atlas; ledger the re-rolls per asset).

### Task 7: Rooms, doors, hearts

**Files:** assets for `floor_1`–`floor_8`, `wall_mid`, `wall_top_mid`, `wall_left`, `wall_right`, `wall_edge_left`, `wall_edge_right`, `wall_hole_1`, `wall_hole_2`, `wall_banner_green`, `wall_banner_red`, `doors_leaf_closed` (64×64 target), `floor_ladder`, `ui_heart_full|half|empty` — static, so a few per sheet (ref = the originals ×16 in a row; the prompt says "N separate tiles … each must tile seamlessly with itself and its neighbours").

- [ ] Step 1: Generate, process (one frame per tile, no stabilise), pack.
- [ ] Step 2: Browser check: a floor room, the boss room with the ladder, a pillar arena — no visible seams or misaligned wall joints (Review Focus 4); hearts readable full/half/empty; re-roll up to 3 times.
- [ ] Step 3: Commit `feat(art): rooms, doors, ladder and hearts redrawn`.

### Task 8: Item icons and shots

**Files:** assets `items-1`…`items-3` (6 icons per sheet, each the object from the spec table, gross-funny, readable at 16×16 world px, no reference strip: the style reference only), `shots` (the 10 looks + enemy glob, 28×28; grape green-brown, enemy glob purple, default warm orange).

- [ ] Step 1: Generate, slice per icon, fit to 64×64 / 28×28 centred, pack; contract test PASS.
- [ ] Step 2: Browser check: item room with two icons, the item list on the end screen, shots of each look in flight (with and without outline).
- [ ] Step 3: Commit `feat(art): item icons and shot looks`.

### Task 9: Owner review and release

- [ ] Step 1: `sheet` → `art/raw/contact-sheet.png` (every frame); hero and boss GIFs; screenshots of a floor room, a boss room and a duel; `CREDITS.txt` (0x72 CC0 originals; redrawn with OpenAI image generation through Codex).
- [ ] Step 2: Show the owner; apply changes they ask for (back to Tasks 6–8).
- [ ] Step 3: After the whole-branch review, fix pass and the owner's yes: merge to `main`, push (Render builds and serves), check the live page.
