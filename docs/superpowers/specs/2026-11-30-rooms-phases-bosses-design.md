# Duelo na Masmorra: handmade rooms, phases, new monsters, special shots, boss rush

Date: 2026-11-30. Builds on `2026-11-29-content-and-match-design.md` (own floors, 3 bosses, 8 enemy kinds, 18 items, pillar arenas, solo mode, invites, music) and `2026-11-30-art-remake-design.md` (style D art, Codex pipeline). Live at https://simplegame-nt0r.onrender.com (every push to `main` ships page and server together).

## Intent

The owner wants the game's content much closer to a room-based roguelike in the style of The Binding of Isaac, which they named as the reference for mechanics. Their list, in their words (pt-BR, translated):

1. A boss rush mode.
2. A better start screen.
3. The duel against the computer with 3 difficulty levels; the hardest predicts where the player is going to hit its shots.
4. Items that change the shot, turning it into a laser, a lightning bolt, etc.
5. Challenge rooms: a hard path, with a button that switches the traps off.
6. Room generation like Isaac: many rooms with a predefined layout of obstacles and enemies.
7. More bosses and enemies, "by any means available".
8. Other phases/places, the way Isaac has its themed floors.
9. Visuals made as before: take predefined animated sprites and have Codex (ChatGPT) redraw them in the game's style.

Why: the game works end to end but every floor room is an empty box with randomly placed enemies, there is one look, three bosses and one kind of shot. The owner wants variety and the "one more run" pull of the genre.

All player-facing text stays in Brazilian Portuguese. Isaac is a mechanics reference only: every name, item, monster, boss, phase and look is original (no Brimstone, no Burning Basement, no Isaac characters or art).

## What the owner decided

- **Phases: one phase per round ("A").** In a best-of-3 match each round goes one phase deeper and harder (round 1 phase 1, round 2 phase 2, round 3 and any tie-break rounds phase 3). A single-round match, training and the solo mode draw the phase from the round seed. Match length stays as today.
- **Images by Codex** (ChatGPT login, `$imagegen`), with the reference-strip method of the art remake: original 0x72 sprite as the content reference, approved style D as the style reference.
- The order of the parts below (proposed, not objected to).
- Earlier standing rulings still apply: floors have no time cap; detail calls are mine, listed for the owner afterwards; honest status including what is untested.

## Goals

1. Floor rooms are handmade layouts (obstacles plus enemy positions) drawn from a library, and enemies walk around obstacles.
2. Every floor has an optional challenge room: a trap path to a button that switches the traps off and opens a chest with an extra item.
3. Six new items that change what a shot is (laser, lightning, explosive, boomerang, charged beam, ghost), working on the floor and in online duels.
4. The computer opponent has three levels; the hardest leads its shots and dodges.
5. Nine new enemies and three new bosses (six bosses in all, two per phase).
6. Three phases with their own look, monsters and bosses.
7. A solo boss rush mode with a best time.
8. A clearer, better-looking start screen.

## Non-goals

- Boss rush online (solo only this time; it can become an online room type later).
- Items or health carrying over between rounds; more than one floor per round.
- New heroes or character select; active (button) items; coins or shops.
- Rebalancing the existing 18 items; changing music (all phases share today's music).
- New duel arena layouts (arenas only take the phase's look).
- Netlify (deploys blocked by credits); Render stays the only live host.

## Anti-goals (a failure even if it technically works)

- Copying Isaac's names, items, monsters, bosses, phases or look.
- A room that blocks a door, traps the player, or puts an enemy where it can never be reached or killed.
- Enemies stuck on rocks, walking through them, or pushed into them.
- Damage the player could not see coming: traps and area attacks are telegraphed, like the bosses' today.
- A special-shot item that decides duels by itself (see the balance check in Part 3).
- Online desyncs, or a client able to claim items its floor did not offer.
- Breaking what works: online duels, best of 3, invites, record, solo, practice, music; all current tests (331) stay green.
- A start screen that is harder to use with thumbs than today's.

## Constraints

- `shared` stays deterministic: seeded RNG only, no `Math.random`, no wall clock. Floors run on the phone; duels run on the server and are predicted on the phone with the same code.
- Rooms are 15×9 tiles of 16 px (240×144 world px), 30 ticks/s, health in half hearts, 30 ticks of invulnerability after a hit, stat caps in `STAT_CAPS`.
- Mobile first: two thumb sticks, no new buttons during play. Readable on a 6" phone in landscape (1024×576 canvas, world zoom 4).
- Server authority for duels; the server keeps validating builds against the floor seed.
- Free hosting only. No new runtime dependencies unless unavoidable.
- Tests: unit tests in `shared`/`client`/`tools/art`; server tests against a real Colyseus test server, never mocks.
- **Art:** Codex `$imagegen` on the owner's ChatGPT Plus plan, no API key, no spending. If the plan's image limit is hit, wait for the reset; never pay or switch accounts. Pipeline `npm run art -w tools/art -- <command>` (ref, gen, process, pack, gif, sheet); atlas at 4 texels per world pixel; frame names stay 0x72-style. New art keeps the approved style (`art/reference/approved-orc-run.png`).
- **Unused 0x72 sprites** (content references for new art): `slug`, `tiny_slug`, `zombie`, `ice_zombie`, `muddy`, `chort`, `wogol`, `orc_shaman`, `orc_warrior`, `doc`, `angel`, plus `crate`, `column`, `hole`, `skull`, `floor_spikes_anim`, `button_red_up/down`, `lever_left/right`, `chest_full_open_anim`, `bomb`, `wall_fountain_*`, extra banners. There is no unused *big* monster: new bosses are generated as big versions of small sprites.
- Release order whenever the protocol changes: push `main`, wait until Render answers the new behaviour, done (the page ships with the server). Bump `PROTOCOL_VERSION` whenever floor items, duel rules or synced state change.

## Approaches considered

1. **Handmade layouts as text grids in `shared`, filled by phase (chosen).** Each layout is a 15×9 string grid: obstacles plus enemy *slots by role*; the phase decides which monster fills each slot. One library serves all phases; mirroring doubles it. Deterministic, the same on phone and server, and every layout can be checked by a test (doors connected, enemies reachable).
2. **Random obstacle scattering per room.** Rejected: the owner asked for predefined layouts, and random scatter makes unfair or blocked rooms that tests can't reason about.
3. **An external level editor (Tiled JSON).** Rejected for now: a new tool and format for ~35 layouts that fit comfortably in text.

For art, the reference-strip method is the owner's (Goal 9). For bosses with no big sprite, the call is a big redraw of a small sprite (the model is asked for a 2× tall boss version of the character, matching the existing big demon's size); fallback, only if that fails, is another CC0 pack with its licence recorded.

Who writes what: I write the code; Codex makes the images (owner: "use o codex do chat gpt para as imagens").

## Decided design

Eight parts, in this order. Each part is planned, built, tested, reviewed and released before the next starts. Parts 1–2 and 5–6 need art; art for a part is generated during that part.

### Part 1: handmade rooms

- **Obstacles** (new tile kinds in the room state, per tile):
  - *Pedra* (rock): blocks walking and all shots. Only explosions break it (Part 3).
  - *Caixote* (crate): blocks walking and shots; breaks after 3 damage from the player's shots.
  - *Buraco* (pit): blocks walking; shots and flying enemies pass over it.
  - *Espinhos* (spikes): walkable; touching them hurts 1 (half a heart) through the normal invulnerability.
- **Layout library** in `shared`: about 25 normal layouts at launch, each tagged with a difficulty tier (1–3, picked by room depth like today's budget) and optionally mirrored left-right and/or top-bottom by the seed. A floor never repeats a layout. Start room: empty. Item room: a few decorative rocks only. Boss rooms: open (corner obstacles at most) so big bosses never stick.
- **Enemy slots by role**: walker, shooter, flyer, heavy, swarm (a swarm slot spawns a group like today's tiny zombies). The phase's pool fills each role (Part 6; until then, today's monsters fill them). A layout may also name a specific kind.
- **Layout rules, enforced by a test over every layout and its mirrors**: the tile in front of each of the four doors is free; all four door tiles connect through walkable tiles; every walker/heavy slot is on a walkable tile connected to the doors; nothing spawns within today's door clearance; at least one walkable tile per 3×3 region so no closed pockets.
- **Pathing:** each tick, one breadth-first search from the player's tile over walkable tiles (fixed neighbour order, so it is deterministic) gives every walker the next tile toward the player; with a clear straight line it walks straight as today. Dashes (charger, ogre) stop at obstacles. Separation never leaves a walker inside a rock, crate or pit. Flyers ignore all obstacles.
- **Bullets:** player and enemy shots stop at rocks and crates (reusing `moveBullets` obstacle handling) and pass over pits.
- **Art (Codex):** pedra, caixote (+ broken frame), buraco, espinhos (4-frame from `floor_spikes_anim`) in the Porão look.

### Part 2: challenge rooms

- Every floor adds one **challenge room** on its own dead end (the generator retries until there is one; the boss keeps the deepest dead end). The minimap shows it in its own colour. It has no enemies, its doors are open, and it is optional.
- Inside: a handmade **trap path** (3–4 challenge layouts plus mirrors): a narrow walkway between pits, *rhythmic spikes* (up 1 s, down 1 s, a short warning flicker before rising) and *dart traps* in the walls (a straight shot every 1.5–2 s, telegraphed by a flash). At the far end is a **floor button**.
- Stepping on the button: all traps in the room stop for good, a click and a flash, and a **chest** opens with one item: the floor's 4th item (`items[3]`). Leaving and coming back keeps the room solved.
- The server accepts `items[3]` once in a validated build (`validateBuild`), so a floor can now give up to three items: one choice, the challenge item, the boss item.
- **Art (Codex, from 0x72):** button up/down, dart trap (wall tile with a slot), chest (`chest_full_open_anim`).

### Part 3: items that change the shot

Six new items; each sets the **shot type**. A newer shot-type item replaces an older one; stat items keep stacking on top (damage, range, speed, triple shot, size; homing and bounce only apply to bullets). Names are my proposal; the builder may polish wording.

| id | Name | Effect |
|---|---|---|
| laser | Ponteiro Laser do Camelô | Each shot is an instant thin beam to its range; hits everything on the line; stops at rocks. Fires a bit slower. |
| raio | Pilha de Controle Remoto | Each shot is an instant short lightning bolt (60% range) that locks onto the nearest target in a 40° cone ahead and jumps to up to 2 more within 40 px. |
| bomba | Bombinha de São João | Shots explode on hitting anything: small area damage, breaks rocks and crates. Never hurts its owner. |
| bumerangue | Chinelo da Mãe | Shots fly out to their range and come back to the shooter, hitting on the way out and back (once each way per target). |
| botijao | Botijão de Gás | Hold the aim to charge (~1 s, a growing glow); letting go fires a thick beam that lasts ~0.5 s and pierces. Releasing early fires nothing. |
| lencol | Lençol de Fantasma | Shots pass through rocks, crates and pillars. |

- Works the same on the floor and in duels. In duels, pillars block shots like rocks but never break (explosions included): arenas stay fixed per seed and need no synced state; Lençol shots pass through them. Beams and bolts are instant: the server adds a short-lived *beam* entity to the duel state (from, to, owner, look) that both phones draw; online prediction of the player's own shots stays as today (shots come from the server).
- **Balance check** (bot simulation, 400 duels each, item vs no item, like the 2026-11-29 pass): every new item wins between 40% and 85%; anything above 85% is toned down before release.
- The bot handles the charged beam (holds the aim, releases when charged).
- **Art:** six item icons (Codex); beams, bolts and explosions drawn in code with the existing effects; the boomerang shot uses a small slipper sprite (Codex).
- `PROTOCOL_VERSION` bump (item pool and duel state change).

### Part 4: the computer in three levels

- After a solo floor, "Duelar" asks **Fácil / Normal / Difícil**; the last choice is remembered on the phone and preselected.
- **Fácil:** reacts in 12 ticks, aim error up to ±0.35 rad, pauses between bursts.
- **Normal:** today's bot.
- **Difícil:** reacts in 2 ticks; aims where the rival will be: solves the intercept from the rival's current velocity and its own shot speed (beams and bolts aim straight); sidesteps shots that will pass within 12 px; keeps its preferred range; switches strafe side less predictably.
- Checked by simulation: Difícil beats Normal ≥ 65%, Normal beats Fácil ≥ 65% (same builds), and a scripted circle-strafing player (today's exploit: 85–99% wins against Normal) loses to Difícil most of the time.

### Part 5: new enemies and bosses

Nine enemies, each redrawn from an unused 0x72 sprite (4-frame run), each with one clear behaviour. Phase in brackets.

| Sprite | Name | Behaviour |
|---|---|---|
| slug | Lesma Gosmenta [2] | Slow; leaves a short-lived slime trail that hurts. |
| tiny_slug | Lesminha [2] | Fast, comes in a group of three (swarm). |
| muddy | Monte de Lama [2] | Sinks into the floor (can't be hit), moves under it toward the player, pops up and fires a ring of 4. |
| zombie | Zumbi Afogado [2] | Walks; when close it pauses, then lunges a short distance. |
| orc_warrior | Orc Brutamontes [1] | Heavy; a shield blocks shots from the front, so you hit it from the sides or back. |
| orc_shaman | Xamã Orc [1] | Keeps away; every few seconds teleports to a free tile (telegraphed) and fires a slow homing shot. |
| chort | Capetinha [3] | Hops over pits to a spot near the player, fires 2 quick shots after landing. |
| wogol | Bicho-Papão [3] | Waits; when the player is in its row or column, rushes along it until it hits something. |
| doc | Doutor da Peste [3] | Throws flasks: a warned landing circle that leaves a burning puddle. |

Three new bosses (generated as big versions of small sprites, the size of today's bosses), each with a signature attack and a second phase at half health, telegraphed like the current ones:

| Phase | Boss | Signature |
|---|---|---|
| 1 | Necromante Supremo (big necromancer) | Raises skeletons (cap alive), rings of shots, teleports when hit too often. |
| 2 | Rainha Lesma (big slug) | Charges leaving slime; spits Lesminhas; at half health splits a trail across the room. |
| 3 | Capetão (big chort) | Huge hops that land in a fire ring; a sweeping fire breath (a telegraphed cone). |

- Boss pools: Porão = Ogro + Necromante Supremo; Esgoto = Zumbi Gigante + Rainha Lesma; Fornalha = Demônio + Capetão.
- Until Part 6 ships, the new enemies join today's single pool by role (table in Part 6) and the new bosses join today's boss draw, so they go live with Part 5.
- A boss's name shows on screen for 2 s when its room is entered (my call: six named bosses would otherwise be anonymous).
- Each new monster's behaviour has unit tests in `shared`, like today's.

### Part 6: three phases

| # | Name | Look | Monsters added to the base pool |
|---|---|---|---|
| 1 | Porão | today's tiles | today's enemies + Orc Brutamontes, Xamã Orc |
| 2 | Esgoto | wet green stone, murky water pits | Lesma, Lesminha, Monte de Lama, Zumbi Afogado |
| 3 | Fornalha | scorched brick, lava pits (pits only, no extra damage) | Capetinha, Bicho-Papão, Doutor da Peste |

- Each phase: its own floor and wall tiles and obstacle looks (Codex retheme of today's tiles, same frame layout under a phase prefix), its role pools, its two bosses.
- **Roles and pools.** All eight current enemies stay available in every phase; a phase adds its own monsters, and when a role has phase monsters, two out of three slots of that role draw from them. Every role has fillers in every phase:

| Role | Base (all phases) | Phase 1 adds | Phase 2 adds | Phase 3 adds |
|---|---|---|---|---|
| walker | chaser, pumpkin | — | Lesma Gosmenta, Zumbi Afogado | — |
| shooter | shooter, skeleton | Xamã Orc | Monte de Lama | Doutor da Peste |
| flyer | bat | — | — | Capetinha |
| heavy | orc, charger | Orc Brutamontes | — | Bicho-Papão |
| swarm | tinyZombie | — | Lesminha | — |
- Difficulty: phase 2 and 3 rooms use their own tiers and at most one more enemy per room than phase 1; floors stay 9 rooms plus the challenge room.
- A title card when the floor starts ("Fase 2 · Esgoto"); the duel arena and the practice arena take the phase's look.
- Phase = best of 3 ? min(round, 3) : drawn from the round seed. Both phones and the server compute it from state they already share. `PROTOCOL_VERSION` bump.

### Part 7: boss rush (solo)

- Menu → "Boss rush". Start: choose 1 of 2 items. Then the six bosses in order (Porão's two, Esgoto's two, Fornalha's two), each in its phase's room look; after each win a heart and a choice of 1 of 2 items. Dying ends the run.
- End screen: bosses beaten, total time, and the best time on this phone (stored like the record; only full clears set a best time).
- Items come from a seeded pool like a floor's; no online play.

### Part 8: start screen

- Today: a title in text, one hero sprite, six text buttons in a column, the room list on the right, settings as text buttons.
- New, in direction (the look is shown to the owner before building it: two mockups, owner picks):
  - a pixel-art logo "Duelo na Masmorra" (Codex) over a living dungeon backdrop (torches flicker, a monster or two crosses the floor);
  - two big choices: **Jogar online** (create 1 round / best of 3, invite a friend, open rooms list) and **Jogar sozinho** (floor + duel vs computer, boss rush, free training), plus "Como jogar";
  - nickname and record on a small card; sound, music and fullscreen as icon buttons in a corner;
  - pixel-framed buttons (9-slice panel art) instead of plain rectangles, big enough for thumbs.
- Invite landing ("Você foi convidado…") and the lobby keep working as today.

## Art budget

About 35 generations: Part 1 ≈ 4, Part 2 ≈ 3, Part 3 ≈ 2 (icon sheet, slipper), Part 5 ≈ 12, Part 6 ≈ 6 (two tilesets and obstacle looks), Part 8 ≈ 3 (logo, panel, mockups). Each generation is checked against the original as in the remake (GIF before/after, contact sheet).

A part goes live only with its final art: placeholder art never reaches `main`. If the Plus image limit is hit, that part waits on its branch for the reset while the next part's code goes ahead on its own branch. Waiting for the owner to pick a Part 8 mockup does not block other parts.

## Left to the builder

- Exact layouts, numbers (speeds, timers, damage, hit points) and wording, within the rules above; balance by simulation where the part says so.
- Data shapes (room grid, beam entity, phase pools) and file split.
- How the boss rush reuses the floor scene and room code.
- Whether a part needs a protocol bump beyond the ones listed.
- Mirror rules per layout (some layouts may forbid a mirror).

## Calls I made (for the owner to check)

- Phase names and themes (Porão, Esgoto, Fornalha) and which monsters and bosses go where.
- Obstacle set (pedra, caixote, buraco, espinhos); crates breakable by shots, rocks only by explosions.
- Challenge room on every floor, optional, doors open, reward = one extra item from a chest.
- The six shot items, their names, and "newest shot type wins".
- Boss rush solo only, six bosses in phase order, item choice between bosses.
- Boss name card on entering a boss room.
- Role pools per phase (Part 6 table); new monsters live from Part 5 in today's single pool.
- Duel pillars never break, not even to explosions.
- No placeholder art goes live; an image-limit wait holds only that part.
- Code written by me (the owner's latest words name Codex for the images); Codex only for images.
