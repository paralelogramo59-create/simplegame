# Duelo na Masmorra: 100 new items with synergies, bullet-hell bosses, a real HUD, designed rooms

Date: 2026-12-07. Builds on every earlier spec (items, shot items, phases, boss rush, extra rooms, audio). Branch `isaac-pack`.

## Intent

The owner's `/goal` (translated): "Improve the game until it is a real bullet hell / roguelike game. Make 100 new items and refine the old ones so they create combinations with the others, like in The Binding of Isaac. Improve bosses with unique, fun attack patterns. Items should carry references, funny phrases or a little text when you pick them up, instead of saying exactly what the item does. Clean up the UI: right now it is mostly text in boxes or floating text. Every item with a unique effect (the botijão, the pilha, the laser) has to synergise, in a good or a bad way, with other items; keep that in mind for every item. Improve the shop, treasure, normal and sacrifice rooms. Use any tool, AI, repo, code, article or skill that helps."

Standing rulings that apply: all player text in Brazilian Portuguese; Isaac is a mechanics reference only (original names, art, jokes); I write the code, Codex draws the images (style D, `npm run art`); detail calls are mine and are listed for the owner afterwards; honest status. The owner is not available for questions during a `/goal`, so this doc records the calls instead of asking.

## What I found (so the design fits the code)

- `shared/src/sim.ts` (floor tick) and `duel.ts` (server duel tick) share `fireShots`, `moveBullets`, `hurt`, `shots.ts`. Items are stat mods (`computeStats`), one "newest shot item" kind, and a few 0/1 flags (`pierce`, `bounce`, `homing`, `shield`, `vampire`, `split`, `rage`, `tea`).
- A floor offers 8 items from a seeded shuffle of all items (`floorItemPool`: 2 in the item room, boss, chest, 2 in the shop, 1 sacrifice) and a duel build is validated against that (`validateBuild`). A build is therefore 3-6 items: **synergy has to be pairwise and frequent**, not "collect 15 items".
- Bosses are timer scripts in `enemies.ts` (rings, fans, dashes, leaps); enemy bullets are plain 3 px orbs. The arena is 240x144 px at 30 ticks/s, player radius 5.
- The HUD is hearts, a rectangle minimap, "Moedas: N", "Menu" and a plain red boss bar; item choices show floating text; every extra room is the same empty box with 4 corner rocks.
- Floors are client-only; only the duel runs on the server. Anything that changes the duel needs the Colyseus schema + `PROTOCOL_VERSION` (11 -> 12).

## Goals

1. 100 new items (102 were planned) and the 30 old ones refined, all with a pt-BR name, a **quip** (reference or joke) and a family; the real effect text lives in a backpack ("Mochila") screen, not in the pickup banner.
2. A synergy model that makes pairs matter: element reactions, named good/bad synergies keyed by mechanic, item families with a trio bonus. A test fails if a unique-effect item has fewer than 2 synergies.
3. Bullet-hell bosses: a pattern library (spirals, walls with gaps, curved and delayed bullets, telegraphed lanes, bullets that burst), every one of the 12 bosses with 3-4 unique attacks and 3 stages, readable telegraphs.
4. A real HUD (framed hearts/armor, item strip, icon minimap, coin pill, boss frame with stage marks, pickup scroll with combo banners, pause + Mochila) and designed shop, treasure, sacrifice, normal and boss rooms.
5. Longer runs so builds can grow: a solo "Descida" (4 floors, build and health carried over, boss at the end of each).

Non-goals: new online modes; actives with a button; pets that follow (orbitals only); changing duel timing or matchmaking; copying any Isaac name or art.

Anti-goals: an item that does nothing visible; a combo the player cannot tell happened (every reaction prints its name); a pattern with no safe path; HUD that covers the sticks.

## Mechanics (stats, all numbers with caps in `STAT_CAPS`)

Existing stats stay. New stats (all 0 unless noted), grouped:

- **Shot pattern**: `back`, `side` (extra bullets behind / to the sides), `spread` (0.2 rad default; trena tightens, espingarda widens), `spiral` (aim rotates every shot), `ring` (every 5th shot is a ring of 8), `burst` (3-round burst), `echo` (each shot repeats once), `wobble`, `pop` (bullets burst into 4 at the end of their range), `crit` (chance, x2), `knock` (push, floor only).
- **Elements** applied by every hit: `fire` (burn DOT), `poison` (stacking DOT), `ice` (slow, 3 hits freeze), `shock` (arc to the nearest enemy), `wet`, `oil`, `fear` (flees), `mark` (+15% taken), `chain` (extra jumps for bolts and arcs). In duels fire/poison are DOT on hp, ice slows the target's fire rate, wet/oil/shock/mark feed the reactions; fear and knock do nothing (they would move a predicted player).
- **Defence**: `armor` (blue half-hearts, lost first, never healed), `dodge` (chance to ignore a hit), `iframes`, `thorns`, `revive` (once), `nova` (ring when hurt), `eraser` (clears enemy bullets when hurt), `panic` (speed burst when hurt), `whistle` (stun all when hurt), `orbit` (circling blockers that hurt and carry your elements), `slowBullets` (enemy bullets near you slow), `mirror` (sometimes reflects a bullet), `wind` (pushes bullets away).
- **Conditional**: `lowHp`, `fullHp`, `still`, `moving`, `streak` (kill chain).
- **Kill / clear / enter**: `killHeal`, `killBoom`, `killCoin`, `contagion` (burn and poison spread on death), `clearShield` (+1 armor per cleared room), `curse` (enemies enter weaker), `redCard` (first touching enemy each room is expelled), `growth` (+damage per cleared room, reset when hurt), `grace` (longer enemy freeze on entering).
- **Graze** (the bullet-hell staple: an enemy bullet passing within 9 px without hitting): `grazeRate`, `grazeHeal`, `grazeCoin`, `grazeDmg`, `grazeShock`.
- **Economy / utility**: `coinDmg`, `magnet`, `luck`, `discount`, `reveal` (whole minimap), `chaosRoom` (random ability each room), `chaosShot` (random ability each shot), `rainbow` (shots cycle fire/ice/poison/shock), `trail` (a trail that carries your elements), `salt` (x3 vs slimes), `holy` (x1.5 vs the undead).
- **Shot kinds** (the newest wins, as before): laser, raio, bomba, bumerangue, botijão, lencol + new **foguete** (rocket) and **onda** (sound wave).

## Synergy model

1. **Reactions** (rules over element stats, run by the hit pipeline; each prints its name over the target): wet+shock *Curto-Circuito* (x1.8 + stun), wet+ice *Congelou Geral* (instant freeze), wet+fire *Chuá* (bad: no burn), oil+fire *Combustão* (a 1.3x hit and a burn that lasts twice as long), oil+shock *Faísca* (ignites), oil+wet *Água e Óleo* (bad: cancel), fire+ice *Choque Térmico* (bad: cancel), poison+fire *Fumaça Tóxica* (half a point more per hit), frozen + blast/heavy *Estilhaçou* (x1.6), burning + fear *Corre que tá pegando fogo*, mark+crit *Na Mosca* (x1.3). These multipliers were lowered in the second balance pass (see below).
2. **Named synergies** (`SYNERGIES`, keyed by mechanic or shot kind, good or bad, one quip each, ~60): e.g. botijão+fire *Gás Inflamável* (a blast along the beam that also burns you if you stand close), botijão+wet bad, botijão+burst/ring/echo bad (the charge ignores them), laser+bounce *Laser de Sinuca*, laser+homing bad, laser+spiral *Ventilador de Laser*, raio+wet, raio+chain, raio+homing, bomba+fire *Napalm*, bomba+ice, bomba+pop, bomba+killBoom, bumerangue+echo/back/knock, lencol+homing, lencol+bounce bad, foguete+homing, onda+ice/shock/knock (wall slam), orbit+element, slowBullets+graze, still+moving bad, ... The in-game banner says **COMBO!** with the name and quip the moment the second half is picked up; the Mochila lists the ones active.
3. **Families** (13 in the end, shown as a small chip): trio bonus (e.g. three *Casa da Mãe* items: +2 max hp and +2 armor). Rare in 3-6 item builds, common in a Descida and in the boss rush.
4. Test: every item that introduces a mechanic appears in at least 2 synergies (and the 8 shot kinds in at least 4, at least one bad).

## Items

102 new, listed in `shared/src/itemData.ts` (id, name, quip, family, mods) with their art in `tools/art/src/assets.ts`. Families (13 in the end): Casa da Mãe, Churrasco, Festa Junina, Brincadeira de Rua, Obra, Boteco, Futebol, Retrô/Tecnologia, Folclore, Fé e Simpatia, Praia, Escola, Rua/Camelô, Macabro. 10 items in all are rare (boss and sacrifice only): the old coroa, estrela and relógio, and fogão de quatro bocas (circling bodies), benção, picanha, camisa 10, código Konami, orelhão and terço. Floor-only by design (a duel cannot use them): knock, fear, killCoin, grazeCoin, coinDmg, magnet, discount, luck, reveal, curse (flagged `duel: false`, shown in the Mochila).

Old items are refined, not replaced: pimenta burns, cacho de uva poisons, espeto pierces, marreta knocks, pilha shocks, lençol frightens; every old item gets a family and a quip. Numbers were re-measured with the bot: see the balance section below.

## Bosses

`shared/src/patterns.ts`: pure emitters (ring, fan, spiral arm, wall with a gap, rain, aimed stream, flower, lane warning) plus bullet properties (`accel`, `curve`, `fuse` -> burst, `delay` -> aim, `bounces`, look). `bosses.ts` (split out of the 1000-line `enemies.ts`): each boss is a list of attacks picked by stage; each attack = telegraph, execute, rest. Stage 2 at 50% hp, stage 3 at 25% (exists). Planned signature attacks: Ogro (barrel roll, shock-ring leap), Necromante (soul spiral, graveyard grid, homing skulls), Rei Rato (stampede rows, pipe bursts, tail sweep), Zumbi Gigante (vomit cone, stomp wave, acid rain), Rainha Lesma (goo walls, splitting bubbles), Jacaré (lane bite, trash net), Demônio (cross of fire, ember spiral, imp pact), Capetão (flame fan sweep, meteors), Ferreiro (hammer shock lines, bouncing sparks), Bibliotecário (silence: freeze then aim, curved pages, falling shelves), Golem (page rings, ink lanes), Rei da Masmorra (a remix across 4 stages). Fairness is tested by a scripted dodger (every attack has a gap a dodger survives) and by a stand-still player (every attack can hurt).

## UI and rooms

Framed hearts + armor row; item strip; icon minimap (skull, chest, coin, altar, trap); coin pill; boss frame with stage ticks and an epithet card; pickup scroll (icon, name, quip, chips) and a COMBO banner; item cards on pedestals instead of floating text; status icons over enemies; pause overlay with the Mochila (every item with its true effect, active synergies, family progress). Rooms: lit torches and vignette, floor variation without the grid look, props that do not collide; treasure room with carpet, pedestal and light shafts; shop with counter, a shopkeeper who talks and price tags; sacrifice room with a ritual circle, candles and a devil clerk; boss room with carpet, banners and a title card.

## Netcode

`DuelPlayerState` gets `armor` (uint8) and `fx` (uint16, one bit per status). The circling bodies' angle is not sent: the client derives it from the tick. Bullets carry no `look` over the wire (the planned `look` field was not built). `PROTOCOL_VERSION` is 12. Everything else stays on the floor, client-side.

## Approaches considered

- **A. Bespoke code per item** (Isaac-style big switch): fastest for 5 items, unmaintainable and untestable for 100.
- **B. Stat flags + a hit pipeline + reaction/synergy tables (chosen)**: every item is a few numeric mods; behaviour lives in ~60 small, individually tested mechanics; synergy is data. Cost: a larger `Stats` and a refactor of how damage is dealt.
- **C. A general effect/trigger DSL**: most flexible, but speculative; B covers every planned item.

## Parts and order

1. Engine (stats, hit pipeline, statuses, reactions, triggers, orbitals, armor, graze) + tests.
2. Items data + synergies + families + quips + art + a random-build fuzz test.
3. Bullet-hell bosses (patterns, 12 bosses, fairness harness).
4. HUD, banners, Mochila.
5. Rooms.
6. Descida mode, balance with the bot, review, release prep (protocol 12).

Each part ends with typecheck + tests + build + a headless look; a fable reviewer reads the whole branch at the end of parts 2, 3 and 5; nothing is published or installed until the owner says so.

## My calls (the owner can overrule any)

- 102 items instead of exactly 100; 14 families; trio (not pair) family bonus; Mochila instead of exact text in the banner.
- Duels: no fear/knock/slow-movement effects (a predicted player must never be moved by the server); armor, DOT and bullet-side effects work.
- No active-item button, no pets: they would need a new control and new netcode.
- Descida is added because 3-6 item builds cannot show combos; the owner can cut it (it is one commit, 04944af, plus its menu entry).
- Nothing is pushed or deployed from this branch without an explicit request.

## Status on 2026-12-08 (what the branch really does; the sections above are the plan)

Built and committed locally on `isaac-pack` (nothing pushed): the engine (stats, hit pipeline, statuses with reactions, orbiting bodies, armor, graze), 130 items (30 old, 100 new, 10 rare, 13 floor-only) with quips, a Mochila screen, 124 named synergies (97 good, 27 bad) and 13 families, the pattern library and three-stage scripts for the bosses with a dodger-based fairness test, the HUD, designed rooms, menu panels in the same framed look (solo, online, invite, help, achievements, options), protocol 12, the balance pass and the Descida.

### Calls made while the owner was away (all can be overruled)

- Every boss has three stages, the king included (the plan said four for the king); the king's attacks are gold versions of the shapes the others use (fan, rings, spiral, fire rain, stamps, leap).
- Rooms, props, orbs, status icons and the "reaction words" are **drawn in code** for now. The 100 new item icons were drawn by FLUX.1 schnell on the AI Horde (Codex, the image tool, was out of quota until 2026-12-11): two candidates per item (`npm run art -w tools/art -- draw items-6 … items-22`), the best one picked by eye at the size the game shows it and fitted to 64x64 with a one texel dark outline (`fit`, then `pack`). `npm run art -w tools/art -- fallbacks` must print "no stand-in item icons left" before this reaches `main` (the owner's rule is "no placeholder art on main"). The Flux icons are cleaner than the owner-approved style D of the first 30 items, so the owner is shown a sheet of both.
- Duels: a frozen fighter cannot be frozen again until it has thawed for `THAW_TICKS` (90); no single hit takes more than `DUEL_HIT_CAP` (4 half-hearts); burn and poison hurt a duelist `DUEL_DOT_SCALE` (0.5) of what they hurt a monster; the "come back from the dead" (Konami) cancels burn and poison on the revived fighter.
- Reaction names print on the floor only: a duel's state carries no events.
- Descida: the one come-back from the dead is spent for the whole descent; counters that restart per floor (damage that grows with rooms cleared, the kill chain, graze) restart on each floor; "Sem enrolar" (a floor in under three minutes) counts the floors of a descent too, though a carried build makes them easier.
- Bullets spawned inside a wall come out of it (`emerge`) instead of dying there; wall and rain stars spawn at the edge.

### Balance (measured, with one bot)

Method: a throwaway script, the computer at Normal on both sides, the arena of each seed, sides alternating, 14000 duels of random three-item builds, the win rate of each item over the duels it was in. Reference band of the old code (30 items on `main`): 33% to 77%, standard deviation 11.6 points. The first catalogue spread 33% to 86% (12.2); fire, poison, homing and multi-shot dominated because burn and poison skip the one-hit-a-second invulnerability. After the changes in c47b1cf (damage over time halved in duels, homing turn 2.5 to 1.7, mark 30% to 15%, gas 1.25 to 0.9, no hidden Combustão multiplier, trevo, fogão, konami and peteca trimmed) it is 31-35% to 80-81% (11.0-11.4) on two seeds. The strongest named combinations are Fumaça Tóxica (poison and fire, 81-82% of the duels it is in) and Combustão (79-83%), both made of items that are strong alone; left as is. (The message of commit c47b1cf says Combustão wins "about 90%": that figure came from an earlier copy of the code, before the hidden multiplier was removed; the measurement with the repository code, on two seeds, gives 79% and 83%.) The weakest items are floor tools (a map, a tape measure, a hat) that do little in a duel.

Limits: one bot; humans dodge better than the Normal bot, so damage-over-time items are probably still stronger against people than the table says, and dodge or armor items weaker.

### Second balance pass (2026-12-08, branch `balance-pass`)

The owner's report after playing the 130-item build: too easy, the bosses are weak, the item combinations are too strong and take the fun away. Measured first, with the same pilot before and after (a bot that dodges bullets geometrically with a reaction delay of 8 ticks, about a quarter of a second, aims and shoots, takes random item picks; a delay of 3 ticks is the "very good player" row). The pilot is calibrated against itself, not against people: read every number as before versus after.

What the measurements showed on `main` a4ca816:

- Bosses fell in 17, 10, 4 and 2 seconds on the four floors of a Descida (17, 15, 16 and 20 seconds on plain floors of the four phases) and took 1.1, 0.4, 0.3 and 0.1 hits. The stages did not hold a boss back either: damage kept landing across the 50% and 25% lines, so a strong build took a boss from its first stage to dead in a few hits, before the attacks of the later stages ever came.
- The floors 2, 3 and 4 were survived 95%, 100% and 98% of the time; of the chained descents, 29% were finished.
- A build's damage on a dummy, in multiples of an empty build, was x1.8, x3.4, x5.3 and x12.4 on the four floors of a Descida (90th percentile on floor 4: x28).
- A hidden source of damage: burning and poison were timed by `fx.burn % BURN_EVERY === 0`, so a status renewed by every shot hit again at every renewal. A fast shooter burned for up to 3.75 points a second (the design says about 1), and poison level 2 hit up to 10.5 a second; levels 1 and 3 sometimes did nothing at all. Burn and poison now keep their own beat (`Fx.burnT`, `Fx.poisonT`): burn is 0.97 a second, poison about 2.0.

What changed:

1. **Stages cannot be skipped** (`damageEnemy` in `combat.ts`, the only way a monster loses health): a boss's health stops at the line of the stage it is in (half in the first, a quarter in the second) and it takes no damage and no status (`Enemy.hold`) for the `STAGE_PAUSE` of 36 ticks while it changes stage. The client shimmers it pale blue meanwhile.
2. **Boss health**: x`BOSS_HP_SCALE` (2) on every floor; on a Descida also x`DESCENT_BOSS_HP` (1, 1.85, 3.5, 5.3), which keeps a fight at 38 to 45 seconds on every floor against the stronger builds of the later floors; boss rush `RUSH_BOSS_HP` 75, 90, 115, 128, 142, 165, 240 (was 55 to 88, then 160), with the rush levels still multiplying it x1, x1.35, x1.75.
3. **Boss pace**: every boss's first and rest times x0.7; on a Descida the rest is also x`DESCENT_REST` (1, 0.92, 0.85, 0.78). Late stages carry more of the attacks that hurt (Jacaré's spit, Forjador's embers, Golem's leaves and stamps, Zumbi's splash and tide, Chort's burst, Rainha's rings, Bibliotecário's ink rain; the list of each boss's stages 2 and 3 was reordered). The fairness test (a perfect dodger is hit at most 6 times per stage) is untouched and passes.
4. **Monsters on a Descida**: ordinary monsters x`DESCENT_HP` (1, 1.5, 2.5, 3.8) on top of their phase's, and the rooms of floors 3 and 4 are one and two layout tiers deeper than their distance from the start (`DESCENT_TIER`), so they hold more and tougher monsters. Floors 1 and 2 and plain solo floors keep their rooms. More health on the last floor than 3.8 made rooms last 16 to 18 seconds for 2 to 6 points of survival, so it stays.
5. **Combinations**: reactions lowered (Curto-Circuito x2.5 to x1.8, Combustão x1.5 to x1.3, Estilhaçou x2 to x1.6, Na Mosca x1.5 to x1.3, Fumaça Tóxica +1 to +0.5 per hit); the echo repeat hits for `ECHO_DAMAGE` 0.6 of the shot (it was a full second shot, so a point of echo doubled the damage); Estrela Cadente now also slows the shots a little and gives x1.15 instead of x1.25, Cacho de Uva Podre and Relógio Parado fire a little slower, Camisa 10 damage 0.5 and crit 0.15 (was 0.6 and 0.2); the chance that a chest or a choice offers an item that completes a named combination, `BIAS_CHEST` 0.4 to 0.2 and `BIAS_CHOICE` 0.3 to 0.15, so combinations still turn up but are not served.
6. `PROTOCOL_VERSION` 13: the duel sim changed (damage over time, reactions, echo, item numbers), so an old client must not meet the new server.

Result with the same pilot (before is `main` a4ca816), 150 chained descents or 80 independent floors or 40 fights per row. The rows were re-measured after the review fixes below; the pressure row is the one that moved, see the note under the table:

| | before | after |
|---|---|---|
| Boss fight, Descida floors 1 to 4 | 17, 10, 4, 2 s | 38, 45, 44, 43 s |
| Hits taken in that fight | 1.1, 0.4, 0.3, 0.1 | 2.9, 2.4, 2.9, 2.5 |
| Died in the boss fight (typical builds), Descida floors 1 to 4 | 0, 0, 0, 0% | 10, 3, 3, 0% |
| Same, plain floors, phases 1 to 4 (three or four items) | 0, 0, 0, 0% | 13, 5, 20, 28% |
| Floor 1, no items: of the runs that reach the boss, the share that win | 79% | 50% |
| Boss fight, plain floors, phases 1 to 4 | 17, 15, 16, 20 s | 38, 35, 36, 39 s |
| Floors 2, 3, 4 survived (typical build) | 95, 100, 98% | 84, 76, 96% |
| Hits taken in the rooms of floors 2, 3, 4 | 2.3, 2.7, 1.3 | 3.9, 8.4, 5.7 |
| Chained descent finished, delay 8 / delay 3 | 29% / 30% | 8% / 17% |
| Damage on a dummy, floors 1 to 4 (mean) | x1.8, x3.4, x5.3, x12.4 | x1.7, x2.6, x4.0, x7.8 |
| Same, 90th percentile on floor 4 | x28 | x13.8 |
| Boss attacks, hits a minute against a pilot, stages 1, 2, 3 | 3.9, 5.8, 7.5 | 4.4, 6.7, 8.7 |
| Duels, 14000 random three-item builds, two seeds | 31-35% to 80-81% (sd 11.0-11.4) | 31-35% to 81% (sd 10.9-11.3) |

Boss rush, delay-8 pilot, 24 runs per level (so a few points of noise), the chance of surviving each of the seven bosses (re-measured after the review fixes: the same within noise): level 0 (three hearts) 92, 83, 100, 100, 100, 100, 100%; level 1 87, 83, 96, 87, 79, 100, 92%; level 2 (one heart) 58, 67, 92, 75, 87, 96, 87%: about 76%, 44% and 19% to beat all seven.

The boss is the biggest single change for the first floor and the plain floors, which kept their rooms: the soften knobs are `BOSS_HP_SCALE` and, outside a Descida, the x0.7 on every boss's rests (`script(...)` in `bosses.ts`). Floor 4 of a Descida is the opposite case: its pool of health and armor (13 items, 9 to 10 points at the start against 6) and the hearts the rooms drop are the lever left untouched.

Note on the pressure row: that harness starts a boss in stage 2 or 3 by setting its flags at spawn. Now the script starts in stage 1, so each measured stage begins with its stage change and its 1.2 s pause, inside the 50 s window. The drop in stages 2 and 3 (7.7 to 6.7, 9.4 to 8.7) may come from that start, not from the attacks; I have not separated the two. To check: drop the first 2 s of each window and run it again.

Limits, plainly: the pilot is not a person. It dodges geometry better than most people and aims worse, and with no items it dies on floor 1 in about 70% of the runs before and 80% after, so the first floor is the part least measured by this method; floor 4 stays easy for it (95% survived) because the builds there are large, and more monster health did not change that (it only made the rooms longer). Nothing was played by hand. The duel numbers still come from one bot.

### Review before publishing (2026-12-08)

A fresh review of the pass found these, all checked in the code; the four that were real are fixed with a test each:

- A freeze (the Apito grace, or the grace after a revive) stopped the boss's script from running while the flags were already set, so a boss could go from its first stage to its third and never show the second. The line now follows the stage the script has entered, and the script always starts in stage 1, so a boss already below a line still gets its stage change and its pause.
- An arc that reached a boss gathering itself went on to the next monster. It now stops at the boss, as a shot does.
- On a Descida floor the boss's opening wait was not scaled like its rests, so the boss stood still and flashed for about 9 ticks at the start on floor 4 (3 on a plain floor). It now scales too.
- `damageEnemy` now returns the health actually lost (it returned the blow before the stage gate).
- A test of the zombie's death set its stage by hand; it now sets the state the script leaves it in.

Known and not changed: while a freeze holds the script, the client's stage cues (the roar sound and the HUD's stage label) follow the flags and can come a little before the boss's pause. The minions a boss calls (`summons` in `bosses.ts`) keep their base health on every floor. Ordinary monsters get the phase scale and, on a Descida, the floor scale on top; minions do not (the phase part was already so before this pass; the Descida part is new). On floor 4 the minions are therefore weaker, relative to the room's monsters, than the rest of the floor. This is the next lever if the bosses still feel weak there. A laser passes through a boss in its pause while bullets are soaked up; the code comments say that is intended.

### Descida

Four floors, one per phase; the items, coins, armor, health (at least half of the most there is) and the heart containers paid in sacrifices go down with the player; a floor never offers an item already held (an offered slot with an owned item is swapped for a spare of the same rarity, so the boss and the sacrifice room keep giving rare ones). The fourth floor finished earns "Fundo do poço". Not built: a duel against the computer at the end, a score or best time.

### Not verified

Nothing was played by hand on a phone; frame rate on a phone is unmeasured (flames redraw at 12 fps as a precaution); the sim keeps the load small: with a perfect dodger the most enemy bullets alive at once in a boss fight was 70 (Necromante, third stage) and usually 20 to 45, not counting the player's own shots or the minions; the difficulty of the four Descida floors is untested; an online duel was checked once with two headless browser clients against a local server (the floor, then the duel, the arena, shots, hearts and armor on both screens, no console errors; also a room made by one client showing in the other's list and joined by tapping its row), but the statuses, circling bodies and reactions were not seen in an online duel (the builds were whatever the seeds offered); they are covered by the server test and by the solo-duel scene; about 119 of the 124 synergy texts were not checked against their behaviour one by one (the test that fails on a text quoting a wrong number covers only the numbers it knows).
