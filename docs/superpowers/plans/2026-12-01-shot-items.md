# Part 3: Items That Change the Shot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Six new items that change what a shot is (laser, lightning, firecracker, boomerang slipper, charged gas beam, ghost sheet), working on the floor, in solo duels and in online duels, balanced by simulation.

**Architecture:** A shot kind comes from the newest shot item in the build (`Stats.shot`). A new `shared/src/shots.ts` holds the shot engine both simulations share: firing (bullets or beams), beams that hit along a segment, bullet variants (exploding, returning, spectral) and the charge of the gas beam. The floor and the duel each hand the engine a `ShotWorld` (what blocks shots, what can be hit, how a hit is applied). The server syncs beams and the charge; clients draw beams, bolts and blasts in code.

**Tech Stack:** TypeScript, Vitest, Colyseus 0.18 schema, Phaser 4, the `tools/art` pipeline with Codex `$imagegen`.

**Spec:** `docs/superpowers/specs/2026-11-30-rooms-phases-bosses-design.md` (Part 3). Builds on Parts 1–2 (live, protocol 5).

## Global Constraints

- `shared` deterministic (seeded RNG only, tick-based); duels run on the server and are predicted (movement only) on phones; shots always come from the server online.
- Item names and texts pt-BR, as the spec lists them; effects as below. A newer shot item replaces an older one; stat items keep stacking; homing and bounce apply only to `bullet`, `bomba` and `lencol` shots.
- In duels, pillars stop shots like rocks but never break (explosions included); `lencol` shots pass through them.
- Balance: in 400 bot duels against a player with no items, each new item wins between 40% and 85% (tune its mods until it does).
- `PROTOCOL_VERSION` 6 (item pool and duel state change).
- No placeholder art on `main`. Branch `feat/shot-items`; commits end with the session's attribution lines.

## Review Focus

1. A charged gas beam with the thumb lifted early, or a charge carried into a new round or room → charge tests (Tasks 3, 4).
2. A boomerang that never comes back (stuck behind a pillar or rock, or its owner gone) → return tests (Task 2) and duel test (Task 4).
3. A firecracker hurting its own shooter, or breaking a duel pillar or a challenge-room trap/chest → explosion tests (Tasks 2, 4).
4. A laser or bolt hitting through a rock or pillar, or through the arena wall → blocker tests (Tasks 3, 4).
5. A phone on the old protocol joining a room where the rival has a laser it cannot draw → protocol test (Task 5).

---

### Task 1: Shot kind from the build, and the six items

**Files:**
- Create: `shared/src/shots.ts` (types only in this task)
- Modify: `shared/src/types.ts` (`ItemId` + 6; `Stats.shot`), `shared/src/items.ts`, `shared/src/constants.ts` (`DEFAULT_STATS.shot = 'bullet'`)
- Test: `shared/test/items.test.ts`

**Interfaces:**
- Produces:
  - `type ShotKind = 'bullet' | 'laser' | 'raio' | 'bomba' | 'bumerangue' | 'botijao' | 'lencol'` (shots.ts)
  - `Stats.shot: ShotKind`; numeric stats typed `NumericStat = Exclude<keyof Stats, 'shot'>`; `STAT_CAPS: Record<NumericStat, [number, number]>`; `ItemMod.stat: NumericStat`
  - `ItemDef.shot?: ShotKind`; `computeStats` sets `shot` to the newest item's `shot` in pick order (else the base's)
  - Items (id, name, text, mods, shot):
    - `laser` Ponteiro Laser do Camelô — "Tiro vira um laser que atravessa tudo na linha" — fireDelay +4 — `laser`
    - `raio` Pilha de Controle Remoto — "Tiro vira um raio curto que mira sozinho e pula entre alvos" — fireDelay +2 — `raio`
    - `bomba` Bombinha de São João — "Tiros explodem e quebram pedras e caixotes" — fireDelay +3 — `bomba`
    - `bumerangue` Chinelo da Mãe — "O tiro vai e volta, acertando na ida e na volta" — fireDelay +2 — `bumerangue`
    - `botijao` Botijão de Gás — "Segure a mira para carregar; solte para um jato de fogo enorme" — none — `botijao`
    - `lencol` Lençol de Fantasma — "Tiros atravessam pedras, caixotes e pilares" — none — `lencol`
- [ ] **Step 1: Failing tests:** `the newest shot item sets the shot kind`; `stat items keep stacking under a shot item`; `there are 24 items, each with a pt-BR name and text`.
- [ ] **Step 2: Run** `npm test -w shared -- items` — FAIL.
- [ ] **Step 3: Implement.** (Floors now draw from 24 items; `floorItemPool` is unchanged code.)
- [ ] **Step 4: Run** `npm test`, `npm run typecheck` (fix every compile error the new field causes, e.g. `Record<keyof Stats,…>` users) — PASS.
- [ ] **Step 5: Commit** `feat(shared): six shot items and the shot kind of a build`.

### Task 2: Bullet variants — firecracker, boomerang, ghost (floor)

**Files:**
- Modify: `shared/src/shots.ts`, `shared/src/types.ts` (`Bullet.kind?: 'bomba' | 'bumerangue' | 'lencol'`, `Bullet.back?: boolean`), `shared/src/sim.ts` (`fireShots`, `moveBullets`, `hitEnemies`, `step`), `shared/src/blocks.ts` (`blastBlocks`)
- Test: `shared/test/shotkinds.test.ts`

**Interfaces:**
- Produces (shots.ts):
  - `interface ShotTarget { key: number | string; x: number; y: number; r: number }`
  - `interface ShotWorld { blockers: Obstacle[]; targets: ShotTarget[]; hit(key: number | string, damage: number): void; blast?(x: number, y: number, r: number): void; home?: { x: number; y: number } }`
  - `interface Beam { id: number; kind: 'laser' | 'raio' | 'botijao' | 'blast'; x1: number; y1: number; x2: number; y2: number; width: number; ttl: number; damage: number; hits: (number | string)[]; owner?: string }`
  - `BLAST_RADIUS = 14`, `BLAST_TICKS = 8` (draw time), `BOOMERANG_CATCH = 6` (px)
  - `explode(b: Bullet, world: ShotWorld, beams: Beam[], nextId: () => number): void` — hits every target within `BLAST_RADIUS + target.r` once for `b.damage`, calls `world.blast`, adds a `blast` beam (x1=x2, y1=y2, width = 2 × radius, ttl `BLAST_TICKS`)
  - `steerBoomerangs(bullets: Bullet[], homeOf: (b: Bullet) => { x: number; y: number } | undefined): void` — a returning boomerang turns straight at its home each tick at its speed; is removed within `BOOMERANG_CATCH` of home or when home is gone
- Produces (sim.ts): `moveBullets(bullets, obstacles = [], onBlock?, onEnd?: (b: Bullet) => void)` — `lencol` bullets ignore obstacles (not walls); a `bumerangue` bullet that runs out of range or touches a wall/obstacle on the way out turns back (`back = true`, ttl renewed to 1.5× its range time, `hits` cleared) instead of ending, and ignores obstacles on the way back; `onEnd` hears every other removal (range, wall, obstacle)
- Produces (blocks.ts): `blastBlocks(blocks: Block[], x: number, y: number, r: number): void` — rocks and crates whose tile touches the circle become `debris`; nothing else changes
- Rules: `fireShots` gives every bullet `kind` = `stats.shot` when it is `bomba`, `bumerangue` or `lencol`; bounce and homing only for `bullet`/`bomba`/`lencol`; a `bomba` bullet explodes where it touches an enemy, an obstacle or a wall, or runs out of range (no separate direct damage); a `bumerangue` pierces and hits each enemy once going out and once coming back; `lencol` bullets fly over crates without damaging them.

- [ ] **Step 1: Failing tests** (floor rooms built like `blocks.test.ts`): `a firecracker explodes on an enemy and hurts all enemies in reach once`; `a firecracker explodes at a rock and breaks rocks and crates in reach, never traps or chests`; `a firecracker never hurts the player`; `a slipper flies out, comes back and is caught`; `a slipper hits the same enemy going and coming back`; `a slipper that hits a rock on the way out still comes back`; `a ghost shot flies through rocks and crates and leaves crates whole`; `bounce and homing do not apply to slippers`.
- [ ] **Step 2: Run** `npm test -w shared -- shotkinds` — FAIL.
- [ ] **Step 3: Implement.** `RoomState.beams: Beam[]` (empty at room creation) holds blasts; `step` builds the floor `ShotWorld` (blockers = shot-blocking block rectangles, targets = enemies not in the air, `hit` = damage + `landedHit`, `blast` = `blastBlocks` on the room's blocks, `home` = the player).
- [ ] **Step 4: Run** `npm test`, `npm run typecheck` — PASS.
- [ ] **Step 5: Commit** `feat(shared): firecracker, boomerang slipper and ghost shots`.

### Task 3: Beams — laser, lightning and the charged gas beam (floor)

**Files:**
- Modify: `shared/src/shots.ts`, `shared/src/types.ts` (`Player.charge?: number`, `Player.chargeX?: number`, `Player.chargeY?: number`), `shared/src/sim.ts`
- Test: `shared/test/beams.test.ts`

**Interfaces:**
- Produces (shots.ts):
  - `LASER_TICKS = 6`, `LASER_WIDTH = 2`; `RAIO_RANGE = 0.6` (× range), `RAIO_CONE = 20 * Math.PI / 180` (half-angle), `RAIO_JUMP = 40`, `RAIO_JUMPS = 2`, `RAIO_TICKS = 6`; `CHARGE_TICKS = 30`, `GAS_TICKS = 15`, `GAS_WIDTH = 6`, `GAS_DAMAGE = 3` (× damage), `GAS_RANGE = 1.5` (× range)
  - `rayEnd(x: number, y: number, angle: number, length: number, blockers: Obstacle[]): { x: number; y: number }` — the point where a ray stops at the first blocker or the room's inner walls
  - `segmentHits(t: ShotTarget, beam: Beam): boolean` — target circle within `width / 2` of the segment
  - `fireBeam(kind, p, angle, stats, world, beams, nextId)` — laser: a beam to `rayEnd(range)` that hits every target on it once now; raio: picks the nearest target within `RAIO_RANGE × range` inside the cone with a clear line (no blocker between), else a straight bolt of that length; then jumps to the nearest unhit target within `RAIO_JUMP` up to `RAIO_JUMPS` times; one `raio` beam per segment; each target hit once; gas: a `botijao` beam to `rayEnd(GAS_RANGE × range)` with damage `GAS_DAMAGE × damage` that lasts `GAS_TICKS`
  - `stepBeams(beams: Beam[], world: ShotWorld): Beam[]` — gas beams hit any target on them not yet in their `hits`; every beam's ttl goes down; spent beams are removed
  - Charge (in `fireShots` when `stats.shot === 'botijao'`): while aiming, `charge` counts up to `CHARGE_TICKS` and the aim is kept in `chargeX/chargeY`; on the first tick without aim, a full charge with the cooldown at 0 fires the gas beam along the kept aim and sets the cooldown; any release resets `charge` to 0
  - `shotCount` fans beams like bullets (`SPREAD`)
- [ ] **Step 1: Failing tests:** `a laser hits every enemy on its line once, at once`; `a laser stops at a rock`; `a bolt locks onto the nearest enemy in its cone and jumps to two more nearby`; `a bolt with nothing in its cone goes straight and hits nothing`; `a bolt does not lock onto an enemy behind a rock`; `the gas beam needs a full charge and fires when the aim is let go`; `letting go early fires nothing and resets the charge`; `the gas beam hits an enemy that walks into it while it lasts, once`; `triple shot fans three lasers`.
- [ ] **Step 2: Run** `npm test -w shared -- beams` — FAIL.
- [ ] **Step 3: Implement** in the floor `step` (beams stepped after firing; `charge` reset when a room is entered: `enterRoom` sets `player.charge = 0`).
- [ ] **Step 4: Run** `npm test`, `npm run typecheck` — PASS.
- [ ] **Step 5: Commit** `feat(shared): laser, lightning and charged gas beam`.

### Task 4: Every shot kind in duels, and the computer uses the gas beam

**Files:**
- Modify: `shared/src/duel.ts` (`DuelSim.beams`, `stepDuel`), `shared/src/bot.ts`
- Test: `shared/test/duel.test.ts`, `shared/test/bot.test.ts`

**Interfaces:**
- Consumes: Tasks 2–3 engine.
- Produces: `DuelSim.beams: (Beam & { owner: string })[]`; per shooter a `ShotWorld` whose targets are the other living players (`key` = player id, `r` = `PLAYER_RADIUS`), `hit` = `hurt` + `landedHit` for the shooter, blockers = the arena's pillars, no `blast` (pillars never break), `home` = the shooter; boomerangs home to their owner; a player's `charge` is 0 at duel creation
- Bot: when its own stats shoot `botijao`, it keeps aiming until its charge is full, then lets go for one tick
- [ ] **Step 1: Failing tests:** `a laser hits the rival through open ground but not through a pillar`; `a firecracker hurts the rival but never its shooter and never breaks a pillar`; `a ghost shot flies through a pillar`; `a slipper comes back to its owner`; `a slipper whose owner is down is removed`; `the gas beam hurts the rival once per beam`; `the computer charges and fires the gas beam`.
- [ ] **Step 2: Run** `npm test -w shared` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npm run typecheck` — PASS.
- [ ] **Step 5: Commit** `feat(shared): shot items work in duels; the computer uses the gas beam`.

### Task 5: Online — beams and charge in the duel state, protocol 6

**Files:**
- Modify: `server/src/rooms/DuelState.ts` (`DuelBeamState`, `DuelState.beams`, `DuelPlayerState.charge`), `server/src/rooms/DuelRoom.ts` (`syncState`), `shared/src/constants.ts` (`PROTOCOL_VERSION = 6`)
- Test: `server/test/DuelRoom.test.ts`

**Interfaces:**
- Produces: `DuelBeamState { kind: string; x1, y1, x2, y2, width: float32; owner: string }` keyed by beam id, added when the beam appears and removed when it ends; `DuelPlayerState.charge: uint8` (0…`CHARGE_TICKS`)
- [ ] **Step 1: Failing tests** (real Colyseus test server): `a laser shot appears as a beam in the state and hurts the rival`; `a charging player's charge is in the state`; `refuses a page from protocol 5`.
- [ ] **Step 2: Run** `npm test -w server` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npm run typecheck` — PASS.
- [ ] **Step 5: Commit** `feat: beams and charge online (protocol 6)`.

### Task 6: Balance by simulation

**Files:**
- Modify: `shared/src/items.ts` (mods only, if needed)
- Script (not shipped): bot-vs-bot duels in the session scratchpad, like the 2026-11-29 balance pass

- [ ] **Step 1:** Run 400 duels per new item (item vs no items, sides alternating, `botInput` on both sides, random arenas); record the win rates in the ledger.
- [ ] **Step 2:** Any item outside 40–85%: change its mods (fire delay first, then damage), re-run, until all six are inside. Record the final numbers.
- [ ] **Step 3:** `npm test` — PASS. **Commit** `balance: shot items` (only if mods changed).

### Task 7: Art (Codex)

**Files:**
- Modify: `tools/art/src/assets.ts`, `client/src/shots.ts` (`'firecracker' | 'slipper' | 'ghost'` looks; `SHOT_LOOK` for `bomba`, `bumerangue`, `lencol`; slipper rotates), `client/test/atlas.test.ts`
- Generated: 6 item icons (64×64), 3 shot looks (28×28), atlas

- [ ] **Step 1: Failing test:** `has an icon for every item` already covers the 6 icons; `SHOT_LOOKS` length 15.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Assets:** icons sheet `items-4` (`laser`, `raio`, `bomba`, `bumerangue`, `botijao`, `lencol`): "a cheap plastic laser pointer from a street vendor with a red dot", "a fat battery for a TV remote with little sparks", "a bundle of red São João firecrackers with a lit fuse", "a worn blue-and-white rubber flip-flop sandal, the classic mom's slipper", "an orange household gas cylinder with a dented side and a valve", "a white bedsheet ghost with two eye holes, a little dirty"; shots sheet `shots-3` (`firecracker`, `slipper`, `ghost`): "a small red firecracker with a sparking fuse", "a small blue-and-white flip-flop sandal flying, pointing to the right", "a tiny white bedsheet ghost".
- [ ] **Step 4: Generate, process, look, pack**; `npm test` PASS. **Commit** `feat(art): shot item icons and shot looks`.

### Task 8: Drawing beams, bolts, blasts and the charge

**Files:**
- Create: `client/src/beams.ts` (pure: `boltPoints(x1, y1, x2, y2, seed): number[]` zigzag points; `beamStyle(kind)`: colour, width, glow)
- Modify: `client/src/scenes/GameScene.ts`, `client/src/scenes/SoloScene.ts`, `client/src/scenes/DuelScene.ts`
- Test: `client/test/beams.test.ts`

**Interfaces:**
- Produces: `boltPoints` (deterministic per seed, endpoints exact, 4–6 bends), `beamStyle(kind: 'laser' | 'raio' | 'botijao' | 'blast')`
- Draw: laser a thin bright red line with a glow; raio a white-blue zigzag; gas beam a thick orange-yellow flame band; blast an orange ring and a puff; all fade over their ttl. Charging: a growing glow on the player (floor, solo, online from `charge`), with a short tick sound when full. The new items' banners show their names and texts like any item.
- [ ] **Step 1: Failing tests:** `boltPoints starts and ends at the ends, zigzags and repeats for a seed`; `beamStyle covers every beam kind`.
- [ ] **Step 2: Run** `npm test -w client` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Browser check** (dev build): on the floor give the player each item (`f.items.push(...)`, recompute stats) and screenshot each shot; a solo duel with the gas beam and the laser; an online duel between two headless tabs against the local server with a laser and a slipper. `npm test`, `npm run typecheck` PASS.
- [ ] **Step 5: Commit** `feat(client): beams, bolts, blasts and the gas charge drawn everywhere`.

### Task 9: Review and release

- [ ] **Step 1:** One fresh reviewer (model fable) on the whole branch against Part 3 and this Review Focus; one fix pass with tests.
- [ ] **Step 2:** `npm test`, `npm run typecheck`, `npm run build -w client` pass.
- [ ] **Step 3:** Fast-forward `main`, push; wait until the live server accepts protocol 6 and refuses 5.
- [ ] **Step 4:** Live check: training floor loads; an online room creates.
- [ ] **Step 5:** Update project memory.
