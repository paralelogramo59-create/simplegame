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

1. 100+ new items (102 planned) and the 30 old ones refined, all with a pt-BR name, a **quip** (reference or joke) and a family; the real effect text lives in a backpack ("Mochila") screen, not in the pickup banner.
2. A synergy model that makes pairs matter: element reactions, named good/bad synergies keyed by mechanic, item families with a trio bonus. A test fails if a unique-effect item has fewer than 2 synergies.
3. Bullet-hell bosses: a pattern library (spirals, walls with gaps, curved and delayed bullets, telegraphed lanes, bullets that burst), every one of the 12 bosses with 3-4 unique attacks and 3 stages, readable telegraphs.
4. A real HUD (framed hearts/armor, item strip, icon minimap, coin pill, boss frame with stage marks, pickup scroll with combo banners, pause + Mochila) and designed shop, treasure, sacrifice, normal and boss rooms.
5. Longer runs so builds can grow: a solo "Descida" (4 floors, build and health carried over, boss at the end of each).

Non-goals: new online modes; actives with a button; pets that follow (orbitals only); changing duel timing or matchmaking; copying any Isaac name or art.

Anti-goals: an item that does nothing visible; a combo the player cannot tell happened (every reaction prints its name); a pattern with no safe path; HUD that covers the sticks.

## Mechanics (stats, all numbers with caps in `STAT_CAPS`)

Existing stats stay. New stats (all 0 unless noted), grouped:

- **Shot pattern**: `back`, `side` (extra bullets behind / to the sides), `spread` (0.2 rad default; trena tightens, espingarda widens), `spiral` (aim rotates every shot), `ring` (every 5th shot is a ring of 8), `burst` (3-round burst), `echo` (each shot repeats once), `wobble`, `pop` (bullets burst into 4 at the end of their range), `crit` (chance, x2), `knock` (push, floor only).
- **Elements** applied by every hit: `fire` (burn DOT), `poison` (stacking DOT), `ice` (slow, 3 hits freeze), `shock` (arc to the nearest enemy), `wet`, `oil`, `fear` (flees), `mark` (+30% taken), `chain` (extra jumps for bolts and arcs). In duels fire/poison are DOT on hp, ice slows the target's fire rate, wet/oil/shock/mark feed the reactions; fear and knock do nothing (they would move a predicted player).
- **Defence**: `armor` (blue half-hearts, lost first, never healed), `dodge` (chance to ignore a hit), `iframes`, `thorns`, `revive` (once), `nova` (ring when hurt), `eraser` (clears enemy bullets when hurt), `panic` (speed burst when hurt), `whistle` (stun all when hurt), `orbit` (circling blockers that hurt and carry your elements), `slowBullets` (enemy bullets near you slow), `mirror` (sometimes reflects a bullet), `wind` (pushes bullets away).
- **Conditional**: `lowHp`, `fullHp`, `still`, `moving`, `streak` (kill chain).
- **Kill / clear / enter**: `killHeal`, `killBoom`, `killCoin`, `contagion` (burn and poison spread on death), `clearShield` (+1 armor per cleared room), `curse` (enemies enter weaker), `redCard` (first touching enemy each room is expelled), `growth` (+damage per cleared room, reset when hurt), `grace` (longer enemy freeze on entering).
- **Graze** (the bullet-hell staple: an enemy bullet passing within 9 px without hitting): `grazeRate`, `grazeHeal`, `grazeCoin`, `grazeDmg`, `grazeShock`.
- **Economy / utility**: `coinDmg`, `magnet`, `luck`, `discount`, `reveal` (whole minimap), `chaosRoom` (random ability each room), `chaosShot` (random ability each shot), `rainbow` (shots cycle fire/ice/poison/shock), `trail` (a trail that carries your elements), `salt` (x3 vs slimes), `holy` (x1.5 vs the undead).
- **Shot kinds** (the newest wins, as before): laser, raio, bomba, bumerangue, botijão, lencol + new **foguete** (rocket) and **onda** (sound wave).

## Synergy model

1. **Reactions** (rules over element stats, run by the hit pipeline; each prints its name over the target): wet+shock *Curto-Circuito* (x2.5 + stun), wet+ice *Congelou Geral* (instant freeze), wet+fire *Chuá* (bad: no burn), oil+fire *Combustão* (burn x3), oil+shock *Faísca* (ignites), oil+wet *Água e Óleo* (bad: cancel), fire+ice *Choque Térmico* (bad: cancel), poison+fire *Fumaça Tóxica*, frozen + blast/heavy *Estilhaçou* (x2), burning + fear *Corre que tá pegando fogo*, mark+crit *Na Mosca*.
2. **Named synergies** (`SYNERGIES`, keyed by mechanic or shot kind, good or bad, one quip each, ~60): e.g. botijão+fire *Gás Inflamável* (a blast along the beam that also burns you if you stand close), botijão+wet bad, botijão+burst/ring/echo bad (the charge ignores them), laser+bounce *Laser de Sinuca*, laser+homing bad, laser+spiral *Ventilador de Laser*, raio+wet, raio+chain, raio+homing, bomba+fire *Napalm*, bomba+ice, bomba+pop, bomba+killBoom, bumerangue+echo/back/knock, lencol+homing, lencol+bounce bad, foguete+homing, onda+ice/shock/knock (wall slam), orbit+element, slowBullets+graze, still+moving bad, ... The in-game banner says **COMBO!** with the name and quip the moment the second half is picked up; the Mochila lists the ones active.
3. **Families** (14, shown as a small chip): trio bonus (e.g. three *Casa da Mãe* items: +2 max hp and +2 armor). Rare in 3-6 item builds, common in a Descida and in the boss rush.
4. Test: every item that introduces a mechanic appears in at least 2 synergies (and the 8 shot kinds in at least 4, at least one bad).

## Items

102 new, listed in `shared/src/itemData.ts` (id, name, quip, family, mods) with their art in `tools/art/src/assets.ts`. Families: Casa da Mãe, Churrasco, Festa Junina, Brincadeira de Rua, Obra, Boteco, Futebol, Retrô/Tecnologia, Folclore, Fé e Simpatia, Praia, Escola, Rua/Camelô, Macabro. 8 are rare (boss and sacrifice only): fogão de quatro bocas (cross fire), coração de mãe, picanha, camisa 10, código Konami, orelhão, lampião do cangaço, terço. Floor-only by design (a duel cannot use them): knock, fear, killCoin, grazeCoin, coinDmg, magnet, discount, luck, reveal, curse (flagged `duel: false`, shown in the Mochila).

Old items are refined, not replaced: pimenta burns, cacho de uva poisons, espeto pierces, marreta knocks, pilha shocks, lençol frightens; every old item gets a family and a quip. Numbers keep the 46-82% win band of the 2026-11-29 balance pass (re-measured with the bot).

## Bosses

`shared/src/patterns.ts`: pure emitters (ring, fan, spiral arm, wall with a gap, rain, aimed stream, flower, lane warning) plus bullet properties (`accel`, `curve`, `fuse` -> burst, `delay` -> aim, `bounces`, look). `bosses.ts` (split out of the 1000-line `enemies.ts`): each boss is a list of attacks picked by stage; each attack = telegraph, execute, rest. Stage 2 at 50% hp, stage 3 at 25% (exists). Planned signature attacks: Ogro (barrel roll, shock-ring leap), Necromante (soul spiral, graveyard grid, homing skulls), Rei Rato (stampede rows, pipe bursts, tail sweep), Zumbi Gigante (vomit cone, stomp wave, acid rain), Rainha Lesma (goo walls, splitting bubbles), Jacaré (lane bite, trash net), Demônio (cross of fire, ember spiral, imp pact), Capetão (flame fan sweep, meteors), Ferreiro (hammer shock lines, bouncing sparks), Bibliotecário (silence: freeze then aim, curved pages, falling shelves), Golem (page rings, ink lanes), Rei da Masmorra (a remix across 4 stages). Fairness is tested by a scripted dodger (every attack has a gap a dodger survives) and by a stand-still player (every attack can hurt).

## UI and rooms

Framed hearts + armor row; item strip; icon minimap (skull, chest, coin, altar, trap); coin pill; boss frame with stage ticks and an epithet card; pickup scroll (icon, name, quip, chips) and a COMBO banner; item cards on pedestals instead of floating text; status icons over enemies; pause overlay with the Mochila (every item with its true effect, active synergies, family progress). Rooms: lit torches and vignette, floor variation without the grid look, props that do not collide; treasure room with carpet, pedestal and light shafts; shop with counter, a shopkeeper who talks and price tags; sacrifice room with a ritual circle, candles and a devil clerk; boss room with carpet, banners and a title card.

## Netcode

`DuelPlayerState` gets `armor` (uint8), `fx` (uint8 bitmask for the flame/poison/ice tint) and `orbit` (uint8 angle); `DuelBulletState` gets `look`. Bump `PROTOCOL_VERSION` to 12. Everything else stays on the floor, client-side.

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
- Descida is added because 3-6 item builds cannot show combos; the owner can cut it.
- Nothing is pushed or deployed from this branch without an explicit request.
