# Duelo na Masmorra: more content, own floors, better matches

Date: 2026-11-29. Builds on `2026-11-13-roguelike-duel-design.md` (the game as shipped: floor of 9 rooms, then a real-time 1v1 duel; Colyseus server on Render, Phaser client on Netlify).

## Intent

The game works end to end, but it is thin: one boss, four enemy types, ten items, and both players get the same floor and the same two items, so when both finish the duel is a mirror. The owner wants:

- more variety (bosses, enemies, items), with bosses that are clearly the hardest fight of a floor and each have a signature attack;
- real build choices, so the floor decides how strong you are, which was the original idea ("optimize and become more powerful in that floor");
- the remaining improvements from the gap analysis: duels with more tactics, a way to play alone, a way to bring a friend, and better feel.

All player-facing text stays in Brazilian Portuguese. Names, art and attacks are original takes on familiar roguelike mechanics, never copies of a specific game.

## Goals

1. Each player plays their own floor every round, and chooses 1 of 2 items in the item room.
2. Three bosses with a signature attack each and a second phase; four new enemies; eight new items, four of them new abilities that also work in the duel.
3. Duels on three arena layouts with pillars; a full solo mode (floor, then duel against a computer opponent).
4. Invite a friend with a link; local win/loss record.
5. Background music, vibration on hits, and something to do while waiting for the rival's floor.

## Non-goals

- Coins, shops, risk rooms (the owner chose the 2-item choice instead).
- Accounts, online ranking, any database.
- Paid hosting (the São Paulo server option costs money).
- More than one floor per round, or new floor shapes.
- Vibration on iPhone (the web platform does not allow it).

## Anti-goals (would be a failure even if it technically works)

- Damage the player could not see coming: every boss signature attack and area hit is telegraphed on the floor before it lands.
- Bosses that are still easier than a normal room.
- An arena layout that favours one side: layouts are mirror-symmetric left to right.
- A client able to claim items that were not on its floor (the server keeps validating builds).
- Breaking what works now: lobby, rematch, best of 3, forfeits, reconnection, the existing 180 tests.

## Constraints

- The simulation in `shared` stays deterministic: seeded RNG only (`rand(state)`), no `Math.random`, no wall clock. Floors run on the phone; duels run on the server and are predicted on the phone with the same shared code.
- Floors are 15×9 tiles of 16 px (240×144 world px); 30 ticks/s; health in half-hearts (2 hp = 1 heart); invulnerability 30 ticks after a hit; stat caps in `STAT_CAPS`.
- Server authority for the duel; the server never trusts a reported build.
- Mobile first: two thumb sticks, no new buttons during play. Readable on a 6" phone in landscape.
- Free hosting (Render free plan, Netlify free plan). No new runtime dependencies unless unavoidable.
- Tests: unit tests in `shared`/`client` for behaviour; server tests against a real Colyseus test server (as today), never mocks.
- Art from the bundled 0x72 DungeonTileset II (CC0). Unused sprites available: ogre, big_zombie, skelet, tiny_zombie, masked_orc, pumpkin_dude, orc_warrior, orc_shaman, chort, wogol; flasks (red/blue/green/yellow, big and small), many weapons, bomb, skull.

## Approaches considered

1. **Extend the existing shared simulation (chosen).** New enemy kinds get their own behaviour functions next to `chase`/`flutter`/`charge`/`boss` in `sim.ts`; abilities become new `Stats` fields applied where bullets and hits are already handled; area attacks become a small list of hazards in the room state; arena pillars become obstacles that movement and bullets respect. Fits the current code, keeps determinism and server/client sharing, and each feature stays testable on its own.
2. **A generic component/effects system** (enemies composed from behaviour parts, items as effect hooks). More flexible for content later, but it is an abstraction nobody needs yet and it would rewrite working code. Rejected.
3. **Scripted bosses outside the shared simulation** (client-only animations). Would not run identically on server and phone, and floors would stop being reproducible from a seed. Rejected.

The owner chose the order of the five parts below and the calls in them.

## Decided design

The work ships in five parts, in this order. Each part is planned, built, tested and reviewed before the next starts.

**Release (builder's call).** Each part goes live when it is done: push to `main` (Render redeploys the server), then deploy the client to Netlify right after. Because a phone can still have the previous client open, Part 1 adds a protocol version: the client sends it when joining or creating a room, and the server refuses a mismatch with a specific error that the client shows as "Nova versão do jogo. Recarregue a página." Each later part that changes the protocol or the shared movement code bumps the version.

### Part 1: own floors, choose 1 of 2

- **Floors per player.** Each round the server picks one floor seed per player (both stored in that player's state and visible to both phones). A phone builds and plays the floor from its own seed. Map, enemies and items differ between the two players. Luck may differ; that is accepted.
- **Item room choice.** The item room shows two items side by side. Each shows its name and one-line description on the floor under it, readable before touching it. Walking onto one takes it; the other disappears at once.
- **Boss reward.** The boss still drops one item. The floor's three items (two choices, one boss item) are distinct.
- **Server validation.** A reported build is reduced to items reachable on that player's own floor: at most one of the two item-room choices, plus the boss item, each once, in pickup order. Anything else is dropped (modify, never reject), as today.
- The rest of the match flow (progress reports, waiting for both, forfeits, best of 3, rematch) is unchanged.

### Part 2: content

**Bosses.** One per floor, picked from the floor's seed. All three: about 25% more health than today's boss (the Demônio goes from 40 to 50), attacks about 25% more often, and a second phase below half health announced by a flash and a sound. Each has its normal attacks plus a signature attack every few seconds. Telegraphed area hits cost a full heart (2 hp); bullets cost half a heart, as today.

| Boss | Sprite | Normal attacks | Signature attack | Second phase |
|---|---|---|---|---|
| Demônio | big_demon | walks at you; ring of 8 shots every 2 s | **Chuva de Fogo**: glowing circles appear on the floor around the player; about 1 s later fire crashes down on them | more circles, at least one exactly where the player stands; aimed 3-shot volleys between rings |
| Ogro | ogre | three quick telegraphed dashes at the player, then a fan of 5 shots | **Salto Esmagador**: leaps off screen (cannot be hit or touched while airborne); its shadow chases the player for about 1 s; it lands on the shadow, hurting anyone under it, and sends out a ring of shockwave shots | fan of 7; two leaps in a row |
| Zumbi Gigante | big_zombie | walks slowly; 3 aimed shots; summons Zumbis Pequenos (at most 4 alive) | **Gosma Tóxica**: spits blobs whose landing spots are marked; they become green puddles that hurt while the player stands in them and last a few seconds | 5 aimed shots; summons faster; more and longer-lasting puddles |

Hazards (fire circles, landing spots, puddles) disappear when the boss dies. Puddle damage respects invulnerability, so standing in one costs at most one hit per second.

**Enemies.**

| Enemy | Sprite | Behaviour |
|---|---|---|
| Esqueleto | skelet | moves sideways relative to the player; fires a 3-shot spread every 2 s; 4 hp |
| Zumbi Pequeno | tiny_zombie | weak (1 hp) and fast; spawns in groups of 3 |
| Orc Mascarado | masked_orc | slow and tough (6 hp); becomes fast below half health |
| Abóbora | pumpkin_dude | walks at the player; bursts into a ring of 6 shots when it dies |

All four appear in normal rooms, mixed with the current four. Deeper rooms get harder mixes.

**Items (8 new, 18 total).**

| Item | Kind | Effect (floor and duel) |
|---|---|---|
| Ricochete | ability | shots bounce off walls (and arena pillars) once |
| Teleguiado | ability | shots turn gently toward the nearest target: an enemy on the floor, the rival in the duel |
| Escudo | ability | blocks one hit; recharges after 8 s without being hit; shown as a bubble around the player (the rival sees it in the duel) |
| Vampiro | ability | every 3 hits landed (on enemies or the rival) heal half a heart, up to max health |
| Martelo | numbers | +1 damage, slower firing |
| Arco | numbers | much faster and slightly stronger shots, slower firing (a "sniper"; distinct from Estilingue) |
| Poção Azul | numbers | faster movement, faster firing |
| Poção Verde | numbers | +2 hearts, slower movement (a trade-off against Coração Extra's +1 heart) |

With a 1-of-2 choice no item may be strictly worse than another; the builder adjusts numbers or effects to keep every item worth picking in some build (owner's instruction: make the adjustments needed without asking).

### Part 3: better duels

- **Arenas.** Three duel layouts with pillars (blocks of 1 to 2 tiles), picked from the round seed; mirror-symmetric left to right, spawn points clear. Pillars block players and bullets, on the server and in the phone's prediction alike. The current empty arena may be one of the three.
- **Solo mode.** "Treinar sozinho" becomes a full solo match: the player's floor, then a duel against a computer opponent on a random arena, entirely on the phone (no server). The opponent gets a random build of comparable strength (one or two items). It strafes, keeps its range and aims with human-like error and reaction delay. It should be beatable but not trivial. Solo is always one round (builder's call: best-of-3 logic lives in the server room and is not worth duplicating). Results show "Você venceu!"/"Você perdeu" as in online matches, with "Jogar de novo" (new floor, new opponent build) and "Voltar ao menu".

### Part 4: playing with friends

- **Invite link.** A "Convidar amigo" button in the menu asks "1 rodada" or "Melhor de 3", then creates a private room (not in the public list). The waiting screen shows a "Compartilhar convite" button that opens the phone's share sheet with a link to the site carrying the room id; where sharing is not available it copies the link and shows it. Sharing is a second tap on purpose (builder's call): browsers only open the share sheet right after a tap, and creating the room can take up to a minute when the free server is asleep. Opening the link goes straight into that room. A full or closed room shows the existing "Sala cheia ou fechada" notice.
- **Local record.** The menu shows wins and losses from online matches, saved on the phone. Forfeits count. Solo matches do not.

### Part 5: feel

- **Music.** Looping background music synthesized in code (no files), one mood for menu and floor, one for the duel, quieter than the sound effects. A "Música" toggle next to "Som", remembered on the phone.
- **Vibration.** A short vibration when the player is hurt and a longer one on a knockout, where the phone supports it. Off when "Som" is off.
- **While waiting.** The player who finishes their floor first can move and shoot at a training dummy in the arena while waiting. Nothing there affects the match. "Sair da partida" stays available. When the rival finishes, the countdown starts as today.

## Left to the builder

- Exact numbers: health, speeds, timings, radii, turn rates, spawn mixes by depth, the computer opponent's error and delay. Start from the values above and the existing constants; tune by playing.
- Which sprite represents each new item (flasks, weapons, bomb, skull…), and the arena pillar art.
- How the floor's item fields and the per-player seeds are named and shaped in `shared` and in the server schema.
- How abilities are represented in `Stats` (flags or counters), within `STAT_CAPS`.
- The music itself.
- File organization and how each part is split into tasks.
