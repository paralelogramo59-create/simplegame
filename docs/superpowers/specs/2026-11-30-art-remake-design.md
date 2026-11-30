# Duelo na Masmorra: art remake and items with personality

Date: 2026-11-30. Builds on `2026-11-29-content-and-match-design.md` (the game as it is now: own floors, 3 bosses, 8 enemy kinds, 18 items, pillar arenas, solo mode, invites, music). Live at https://simplegame-nt0r.onrender.com (the Render server serves the page; every push to `main` ships).

## Intent

The game uses the free 0x72 DungeonTileset II pack (CC0). It reads as cute and low-detail, and the items are generic ("pick up a blue potion"). The owner wants:

- the same game and the same characters, redrawn with **more detail and less cute** (grosser, more menacing, funny), in **pixel art only**;
- **real frame animations** like today (not a still image bobbing in code), because the owner judged that a single image animated in code would look weird;
- **items with personality**: strange, Brazilian everyday objects with a joke, whose effect you can also see on your shots.

The owner compared four styles and chose **"D"**: bold cartoony pixel art, chunky shapes, thick dark outline, 2–3 shade tones per colour, about 16 colours, grimy. Then the owner rejected new character designs as "deviating too much from the originals" and approved the method below on the masked orc's run animation ("ficou ótimo assim").

The owner works in Brazilian Portuguese; all player-facing text stays pt-BR.

## Goals

1. Every sprite the game draws from the 0x72 atlas is redrawn in the approved style, **faithful to the original design** (same character, colours, silhouette, pose per frame), with more detail and a less cute, more grotesque-funny look.
2. Every animation keeps its frames: the heroes' idle and run (4 frames each) and hit frame; each enemy's and boss's run (4 frames).
3. The 18 items get new names, descriptions and icons (table below); their effects do not change.
4. Shots change look with the items that shape them (table below), for your shots and the rival's.
5. The game plays exactly as before: same world sizes, hitboxes, speeds, behaviours.

## Non-goals

- Gameplay, balance, enemy behaviour, item effects, hitboxes or world sizes.
- New characters, enemies, bosses or items (only redraws and renames).
- Sound and music.
- Menu and HUD layout (only the item names and texts change; hearts get new art).
- Doubling the canvas resolution (an idea from the style test, dropped: style D reads well at the current resolution).

## Anti-goals (a failure even if it technically works)

- Copying another game's characters, items or look (The Binding of Isaac was the mood reference only). Every design is the original 0x72 character redrawn, or an original object.
- Cute characters.
- Characters that stop looking like themselves (owner's explicit complaint about the new hero concepts).
- Animations that jitter or "boil" badly between frames, or a silhouette that no longer matches where the hitbox is (players judge dodges by the sprite).
- Breaking anything that works now: all 301 tests stay green; online duels, solo, invites, record, music unchanged.

## Constraints

- **Generator:** OpenAI image generation through the Codex CLI (`codex exec`, built-in `$imagegen`), signed in with the owner's ChatGPT **Plus** plan. No API key and no extra spending. If the plan's image limit is hit, wait for it to reset; never pay or switch accounts without the owner.
- **Codex output location:** Codex's sandbox is read-only here, so generated images land in `C:\Users\willi\.codex\generated_images\<session>\`; the pipeline copies them from the path Codex replies with.
- **References are the method** (proven on the orc):
  - content reference: the original 0x72 frames of that animation, upscaled ×16 with nearest-neighbour, side by side on a flat grey (#8a8a8a) background, in frame order;
  - style reference: `art/reference/approved-orc-run.png` (the approved orc strip; use it for every generation so the whole set matches), optionally also `art/reference/approved-style-orc.png`;
  - one generation per animation: the model redraws the whole strip at once (this is what keeps frames consistent);
  - prompt essentials (from the approved run): keep the same character design and colours, the same pose and silhouette per frame, facing right, same frame order, frames in one row equally spaced on one ground line; add detail inside the shapes (folds, tears, cracks, a gross touch); background fully transparent; no text, borders or frame lines.
- **Texel density:** 4 texels per world pixel (a 16×23 world-pixel orc becomes 64×92 texels). At the game's zoom 4 on its 1024×576 canvas, one texel is one canvas pixel. World sizes and anchors stay exactly as today.
- **Processing** (proven on the orc): slice the strip into frames by empty columns; scale all frames of an animation by one common factor so the tallest fits the target height; bottom-align on the shared ground line; hard alpha (coverage ≥ 50 % opaque, else transparent). Output each frame at exactly 4× the original frame's size.
- **Atlas:** the new art ships as one atlas with the **same frame names** as today's (`elf_f_run_anim_f0`, `masked_orc_run_anim_f3`, `ui_heart_full`, `floor_3`, …) so animation and frame code keeps working; only the size handling changes.
- **Licence:** 0x72 is CC0 (`client/public/assets/0x72/License.txt`); generated images are the owner's to use under OpenAI's terms. Keep a licence/credits note for the new art.
- **No protocol change:** item ids stay the same (only display names and texts change), shot looks are client-only, and the duel state already syncs each player's `items`.

## Approaches

1. **Reference strips, one generation per animation (chosen).** The original frames go in as the content reference and the approved orc as the style reference; the model redraws the whole strip. Proven on the masked orc: faithful, consistent, one image per animation.
2. **One still image per character, animated in code** (bobbing, squash, flip). Rejected by the owner: it would look weird and lose the run cycles.
3. **New character designs from text prompts** (tried for the heroes). Rejected by the owner: too far from the originals; text prompts also can't keep frames consistent.

## What the owner decided

- Style D; pixel art only; less realistic than the first test; less cute, more detailed.
- Faithful to the original designs, with real frame animations, by the reference-strip method.
- Heroes stay the original elf (player) and knight (rival), redrawn — the invented "bucket kid" and "armoured girl" concepts are dropped.
- Items: the 18 renames below, with the same effects; your shots change look with the last shot-changing item you picked.

### Items (names and texts in pt-BR; effects unchanged)

| id (unchanged) | Name | Text (builder may polish wording) | Shot look |
|---|---|---|---|
| cafe | Café Coado na Meia | Atira mais rápido | — |
| bota | Chinelo Turbinado | Anda mais rápido | — |
| luneta | Binóculo Fundo de Garrafa | Tiros vão mais longe | — |
| pimenta | Molho de Pimenta Vencido | Tiros mais fortes | red sauce drop |
| coracao | Coração de Galinha | Mais um coração de vida | — |
| estilingue | Bodoque | Tiros mais rápidos e longos | pebble |
| trevo | Cacho de Uva Podre | Três tiros de uma vez, um pouco mais lento | grape |
| agulha | Dente de Leite | Tiros atravessam inimigos | tooth |
| bigorna | Tijolo Baiano | Tiros muito fortes, mais lentos | brick chunk |
| lupa | Bola de Gude Gigante | Tiros maiores e um pouco mais fortes | marble |
| ricochete | Chiclete Mascado | Tiros quicam uma vez nas paredes | pink gum |
| teleguiado | Olho de Vidro | Tiros fazem curva até o alvo mais perto | eyeball |
| escudo | Tampa de Panela | Bloqueia um golpe e recarrega em 8 segundos | — |
| vampiro | Dentadura de Vampiro | A cada 3 acertos, recupera meio coração | — |
| martelo | Marreta do Pedreiro | Muito mais dano, atira mais devagar | — |
| arco | Espeto de Churrasco | Tiros muito rápidos e um pouco mais fortes, atira mais devagar | skewer |
| pocaoAzul | Energético Genérico | Anda e atira mais rápido | — |
| pocaoVerde | Marmita da Vó | Mais dois corações, anda mais devagar | — |

- **Shot look rule:** a player's shots use the look of the shot-changing item they picked **last** this floor (for the duel: the last such item in their build, in pick order); none picked → a new default shot (a redrawn warm orange orb). Enemy shots get one new look (a purple slimy glob).
- **Danger stays readable (builder's call, from the review):** today purple means "this can hurt me". Every shot that can hurt you — enemy shots, and the rival's shots in a duel or solo duel — gets a pulsing purple outline drawn in code around whatever look it has; your own shots never have it. A rival with no shot item shoots the purple glob, as today. The grape is drawn green-brown (rotten), not purple, so it can't pass for a dangerous shot. No mine/rival variants of the art are needed.
- Shot looks are drawn at the shot's current size (shot size items still scale them) and rotate to face their direction where it reads better (tooth, skewer); round ones don't rotate.

## The asset list (everything drawn from the atlas today)

- Heroes: `elf_f_idle_anim_f0-3`, `elf_f_run_anim_f0-3`, `elf_f_hit_anim_f0`; `knight_m_idle_anim_f0-3`, `knight_m_run_anim_f0-3`, `knight_m_hit_anim_f0`.
- Enemies (run, 4 frames each): `swampy` (chaser), `imp` (bat), `necromancer` (shooter), `goblin` (charger), `skelet` (skeleton), `tiny_zombie`, `masked_orc` (orc, done), `pumpkin_dude`.
- Bosses (run, 4 frames each): `big_demon`, `ogre`, `big_zombie`.
- Room: `floor_1`–`floor_8`, `wall_mid`, `wall_top_mid`, `wall_left`, `wall_right`, `wall_edge_left`, `wall_edge_right`, `wall_hole_1`, `wall_hole_2`, `wall_banner_green`, `wall_banner_red`, `doors_leaf_closed`, `floor_ladder` (pillars reuse wall tiles).
- UI: `ui_heart_full`, `ui_heart_half`, `ui_heart_empty`.
- Items: the 18 icons (today mapped in `client/src/scenes/BootScene.ts` `ITEM_FRAME`).
- Shots: 9 item shot looks + default shot + enemy shot (today the orbs are drawn in code in `BootScene.makeOrb`).
- The builder greps the client for any other atlas frame name and includes it.

Rough count: about 30 strips/sheets for characters (some heroes need idle and run separately), 18 items, 11 shots, ~20 tiles → roughly 60–80 generations plus re-rolls. Static pieces (tiles, hearts, items, shots) may be generated several per image as a sheet, at the builder's call.

## Calls made after the builder check

- **Frame fixes after generation are allowed when they are scripts**, never hand painting and never runtime code animation: frame alignment, one shared palette per animation, and *stabilising* — for frames 1–3, regions where the original 0x72 frames are pixel-identical to frame 0 (their difference mask scaled ×4) copy frame 0's new pixels, so only what moves in the original moves in the redraw. This targets the idle cycles, whose originals differ by 1–2 px bobs. If an animation still boils after 3 re-rolls plus stabilising, stop and show the owner.
- **Target size:** each animation is scaled so its visible height equals 4× the original's visible height (not the full frame; the elf fills 16 of its 28 rows), and placed so its feet sit where the original's feet sit.
- **Item icons:** 64×64 texels each, with `ITEM_FRAME` remapped to the new frames (today's frames are odd sizes like 6×30).
- **Door:** generated at 64×64 texels (it is drawn with `setDisplaySize(TILE, TILE)`).
- **Long item names** wrap wherever they don't fit.
- **First step:** the processed orc goes into the real game early, to prove the 4-texel display path before generating the rest.
- **Release:** everything stays on the branch until the owner's review below.

## Left to the builder

- How sprites are drawn at 4 texels per world pixel (a scale constant at creation sites, a helper, or another Phaser mechanism) — as long as world sizes, origins and hitboxes stay as today.
- Tiles: seamless edges are the risk; the builder picks the method (reference tile ×16 per tile, or a sheet of tiles) and checks seams in a real room screenshot; re-roll as needed.
- Prompt wording per asset, re-rolls, and when a result is "faithful enough"; the bar is the approved orc.
- Pipeline tooling: scripts live in the repo (e.g. `tools/art/`), raw generations stay out of git (e.g. a git-ignored `art/raw/`), only the final atlas and the two approved references are committed.
- Item icon art direction per item (the object itself, gross-funny, readable at 16×16 world pixels).
- Exact text polish of item descriptions (meaning unchanged).

## Review with the owner

Before release the owner sees: a contact sheet of every new sprite, before/after GIFs of the heroes and bosses, and in-game screenshots of a floor room, a boss room and a duel. Individual re-rolls are the builder's call; a change of direction is the owner's.
