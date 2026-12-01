# Part 2: Challenge Rooms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every floor gets an optional challenge room: a trap path (rhythmic spikes, dart traps, pits) to a floor button that switches the traps off and opens a chest with the floor's 4th item.

**Architecture:** The 9-room tree stays as it is; `generateFloor` then attaches a 10th room of kind `challenge` as a dead end next to the start or a normal room, with a handmade challenge layout oriented to its door. Traps are new block kinds run by `step` from the room tick (deterministic); `stepFloor` detects the button, remembers the room as solved and drops the item. The server accepts that item once.

**Tech Stack:** TypeScript, Vitest, Phaser 4, the `tools/art` pipeline with Codex `$imagegen`.

**Spec:** `docs/superpowers/specs/2026-11-30-rooms-phases-bosses-design.md` (Part 2). Builds on Part 1 (`docs/superpowers/plans/2026-11-30-rooms.md`, live).

## Global Constraints

- `shared` deterministic: trap timing comes from `state.tick` only; no `Math.random`, no clock.
- Rhythmic spikes: up 1 s, down 1 s (period 60 ticks, up 30), a warning before rising (last 10 down ticks). Dart traps: one dart every 1.5–2 s (54 ticks), telegraphed (last 12 ticks before firing).
- The challenge room has no enemies; its door is always open; it is optional.
- Duels untouched. `FLOOR_ROOMS` stays 9 (the rooms the rival's progress counts); a floor has 10 rooms.
- No protocol bump: the page and the server ship together; an old page never sends the 4th item.
- Player-facing text pt-BR. No placeholder art on `main`.
- Branch `feat/challenge`; commits end with the session's attribution lines.

## Review Focus

1. A trap that hurts a player who just walked in, whatever the tick they arrive on → entry test over every start tick (Task 2).
2. A dart line that reaches the door front, so standing at the door is never safe → door-front test (Task 2).
3. The button pressed again after leaving and coming back (a second item) → floor test (Task 3).
4. The reward dropped onto a block or out of reach → reward-spot reachability test (Task 2) and floor test (Task 3).
5. The rival's progress counting the challenge room (showing 10/9) → `clearedRooms` test (Task 1).

---

### Task 1: The challenge room on the floor

**Files:**
- Modify: `shared/src/types.ts` (`RoomKind` + `'challenge'`; `FloorLayout.challengeId`), `shared/src/floor.ts`, `shared/src/floorSim.ts` (`clearedRooms`), `client/src/scenes/GameScene.ts` (`reportProgress` uses `clearedRooms`)
- Test: `shared/test/floor.test.ts`, `shared/test/floorSim.test.ts`

**Interfaces:**
- Produces:
  - `FloorLayout.challengeId: number` (always `FLOOR_ROOMS`, the last room)
  - `clearedRooms(f: FloorState): number` — cleared rooms, not counting the challenge room
- The challenge room: `kind: 'challenge'`, one door, `depth` = its neighbour's + 1, `spawns: []`, `blocks` from Task 2 (until Task 2 lands: `[]`).

- [ ] **Step 1: Write the failing tests** (200 seeds):
  - `adds one challenge room as a dead end next to the start or a normal room` — `rooms.length === FLOOR_ROOMS + 1`; exactly one room has kind `challenge`, its id is `challengeId`; it has one door; the room behind that door is `start` or `normal`; it is grid-adjacent to no other room; doors stay symmetric
  - update `builds a tree of 9 rooms…` to count the 9 tree rooms (all rooms except the challenge room) and `FLOOR_ROOMS + 1` in total
  - update `starts at the grid centre and puts boss and item rooms on distinct dead ends, boss deepest` so the challenge room is left out of the dead ends compared
  - `clearedRooms leaves the challenge room out` (floorSim: enter the challenge room; `f.cleared[challengeId]` is true and `clearedRooms(f)` does not count it)
- [ ] **Step 2: Run** `npm test -w shared` — expected FAIL on the new/updated tests.
- [ ] **Step 3: Implement.** After the boss kind is drawn: candidates are grid cells inside the grid, not taken, with exactly one taken neighbour, which is `start` or `normal`; sorted by `(gy, gx)`; pick one with `rng`; no candidate → `tryLayout` returns `null` (retry).
- [ ] **Step 4: Run** `npm test` and `npm run typecheck` — PASS.
- [ ] **Step 5: Commit** `feat(shared): every floor gets a challenge room`.

### Task 2: Challenge layouts and trap blocks

**Files:**
- Modify: `shared/src/types.ts` (`BlockKind` + `'turret' | 'button' | 'chest'`; `Block.phase?: 0 | 1`, `Block.dir?: Dir`), `shared/src/constants.ts`, `shared/src/layouts.ts`, `shared/src/blocks.ts`, `shared/src/floor.ts` (challenge room blocks)
- Test: `shared/test/layouts.test.ts`

**Interfaces:**
- Produces (constants): `SPIKE_PERIOD = 60`, `SPIKE_UP = 30`, `SPIKE_WARN = 10`, `TURRET_PERIOD = 54`, `TURRET_WARN = 12`, `DART_SPEED = 100`, `DART_RANGE = 200`
- Produces (layouts.ts):
  - legend additions: `x` spikes phase 0, `y` spikes phase 1, `b` button, `k` chest, `U` `D` `L` `R` dart trap firing up/down/left/right
  - `mirrorGrid` also swaps `L`↔`R` when flipping X and `U`↔`D` when flipping Y
  - `CHALLENGE_LAYOUTS: readonly { door: 'down' | 'left'; grid: readonly string[] }[]` — 2 with the door at the bottom, 2 with the door on the left
  - `challengeGrid(index: number, door: Dir, flip: boolean): string[]` — layout `index` turned to `door` (`up` = flip Y of a `down` layout, `right` = flip X of a `left` layout); `flip` mirrors along the other axis; throws if the layout's family does not fit `door`
- Produces (blocks.ts):
  - `blocksWalk`: + turret, chest; `blocksShots`: + turret, chest; button walkable and flat
  - `spikeStage(tick: number, phase: 0 | 1 | undefined, off: boolean): 0 | 1 | 2 | 3` — static spikes (`phase` undefined) are always 3; `off` → 0; else with `t = (tick + phase * SPIKE_UP) % SPIKE_PERIOD`: `t >= SPIKE_UP` → 3, `t >= SPIKE_UP - SPIKE_WARN` → 1 for the first half of the warning, 2 for the second, else 0
  - `onSpikes(blocks, x, y, tick = 0, off = false): boolean` — true only when the point's tile is spikes at stage 3
  - `turretFires(b: Block, tick: number): boolean` — `(tick + (b.col * 11 + b.row * 7)) % TURRET_PERIOD === 0`
  - `turretWarning(b: Block, tick: number): boolean` — one of the `TURRET_WARN` ticks before it fires

- [ ] **Step 1: Write the failing tests** in `layouts.test.ts`, over every challenge layout in both flips and its door's two orientations:
  - `challenge grids are 7 rows of 13 legend characters, one button, one chest, no enemy slots`
  - `keep the door front plain floor and the button and the reward spot reachable` — reward spot = `freeSpot(blocks, chest centre)`; reachable = 4-connected from the door front over tiles that do not `blocksWalk`
  - `walking straight in at top speed for the entry grace costs no health, whatever the tick` — for start ticks 0…59, player at `DOOR_POINT[door]` pushing inward with speed `STAT_CAPS.speed[1]`, `step` for `ENTER_GRACE` ticks (with the room's `blocks`), hp unchanged
  - `standing at the door front is safe` — idle at `DOOR_POINT[door]` for 120 ticks from each start tick 0…59, hp unchanged
  - `mirrorGrid turns dart traps with the flip` (`'R'` → `'L'` flipping X, `'U'` → `'D'` flipping Y)
  - `spikeStage follows the 60-tick rhythm with a warning, and phases alternate` (phase 0: ticks 0–19 → 0, 20–24 → 1, 25–29 → 2, 30–59 → 3; phase 1 is phase 0 shifted by 30; `off` → 0; static → 3)
  - `turretFires once every TURRET_PERIOD ticks and warns TURRET_WARN ticks before`
- [ ] **Step 2: Run** `npm test -w shared -- layouts` — FAIL.
- [ ] **Step 3: Implement**, author the 4 layouts (narrow walkways between pits, alternating `x`/`y` spikes with safe floor between them, dart traps whose lines end on rocks or walls before the door front, the button at the far end with the chest beside it), and give the challenge room its blocks in `generateFloor` (`challengeGrid` with `rng` for index among the door's family and `flip`).
- [ ] **Step 4: Run** `npm test`, `npm run typecheck` — PASS.
- [ ] **Step 5: Commit** `feat(shared): challenge layouts with rhythmic spikes, dart traps, button and chest`.

### Task 3: Traps, the button and the reward

**Files:**
- Modify: `shared/src/types.ts` (`Bullet.look?: 'dart'`, `RoomState.trapsOff?: boolean`), `shared/src/sim.ts` (`step`), `shared/src/floorSim.ts` (`FloorState.solved`, `buildRoom`, `stepFloor`), `shared/src/build.ts`
- Test: `shared/test/traps.test.ts`, `shared/test/floorSim.test.ts`, `shared/test/build.test.ts`

**Interfaces:**
- Consumes: Task 2's `spikeStage`/`onSpikes`/`turretFires`, constants.
- Produces:
  - `step`: spikes hurt via `onSpikes(blocks, p.x, p.y, state.tick, state.trapsOff)`; unless `trapsOff`, every turret that `turretFires` this tick adds an enemy bullet `{ look: 'dart', radius: 2, damage: 1 }` starting just outside its tile in its `dir`, at `DART_SPEED`, ttl from `DART_RANGE`
  - `FloorState.solved: boolean[]`; `buildRoom` sets `room.trapsOff = f.solved[roomId]` for the challenge room
  - In `stepFloor`, when the player's centre is on the button tile of an unsolved challenge room: `f.solved[id] = true`, `room.trapsOff = true`, darts in flight removed, and an item pickup `layout.items[3]` (no `choice`) at `freeSpot(room.blocks, chest centre)`
  - `reachableItems(seed)` = `items.slice(0, 4)`; `validateBuild` also keeps the challenge item, once

- [ ] **Step 1: Write the failing tests:**
  - `traps.test.ts`: `rhythmic spikes hurt only while up`; `traps off: spikes never hurt and darts stop`; `a dart trap fires a dart in its direction that hurts and stops at a rock`; `darts start outside the trap tile`
  - `floorSim.test.ts`: `stepping on the button switches the traps off and drops the 4th item by the chest`; `the room stays solved and gives nothing more after leaving and coming back`
  - `build.test.ts`: update `reachableItems` to 4 items; `keeps the challenge item once, with one choice and the boss item` (and `never keeps more than three items`)
- [ ] **Step 2: Run** `npm test -w shared` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` (server tests use `validateBuild` through a real Colyseus room) and `npm run typecheck` — PASS.
- [ ] **Step 5: Commit** `feat(shared): traps run, the button solves the challenge room and drops its item`.

### Task 4: Challenge art (Codex)

**Files:**
- Modify: `tools/art/src/assets.ts`, `client/src/frames.ts`, `client/src/shots.ts` (`'dart'` look, rotates), `client/test/atlas.test.ts`
- Generated: `art/frames/*.png`, atlas

**Interfaces:**
- Produces (frames.ts): `BLOCK_FRAME.turret = 'dart_trap'`, `BLOCK_FRAME.button = 'button_red_up'`, `BLOCK_FRAME.chest = 'chest_full_open_anim_f0'`; `BUTTON_DOWN = 'button_red_down'`; `CHEST_OPEN = ['chest_full_open_anim_f0', 'chest_full_open_anim_f1', 'chest_full_open_anim_f2']`; button and chest frames in `GAME_FRAMES`; `shot_dart` 28×28; `dart_trap` 64×64

- [ ] **Step 1: Failing test** in `atlas.test.ts`: `has the challenge room frames` (dart trap 64×64, dart shot 28×28, button and chest frames pass the 4× rule); `SHOT_LOOKS` length 12.
- [ ] **Step 2: Run** `npm test -w client -- atlas` — FAIL.
- [ ] **Step 3: Assets:** tiles asset `button` (`button_red_up`, `button_red_down`): "a red floor pressure button set in stone: raised, then pressed down"; strip asset `chest` (`chest_full_open_anim_f0..f2`): "a wooden treasure chest with iron bands opening: closed, lid lifting, open with a glow inside"; icons asset `dart-trap` (size 64, `dart_trap`): "a grey stone block carved as a grim gargoyle face whose open mouth is a dark round hole"; icons asset `dart` (size 28, `shot_dart`): "a small wooden dart with a sharp metal tip and red feathers, pointing to the right".
- [ ] **Step 4: Generate, process, compare, pack** (`gen button chest dart-trap dart`, `process` each, `compare button chest`, look at the results, regenerate what fails, `pack`).
- [ ] **Step 5: Run** `npm test` — PASS. **Commit** `feat(art): challenge room button, chest, dart trap and dart`.

### Task 5: Drawing the challenge room

**Files:**
- Modify: `client/src/blocks.ts` (`blockFrame`), `client/src/scenes/GameScene.ts` (blocks per tick, darts, minimap colour, solve feedback)
- Test: `client/test/blocks.test.ts`

**Interfaces:**
- Produces: `blockFrame(b: Block, tick: number, trapsOff: boolean): string` — spikes by `spikeStage` (stage s → `SPIKE_FRAMES[s]`), button `BUTTON_DOWN` when `trapsOff`, chest `CHEST_OPEN[2]` when `trapsOff`, else `BLOCK_FRAME[b.kind]`; `blockView` keeps `flat` (button flat; turret and chest standing)

- [ ] **Step 1: Failing tests:** `blockFrame animates rhythmic spikes with the room tick`; `the button shows pressed and the chest open once the traps are off`.
- [ ] **Step 2: Run** `npm test -w client` — FAIL.
- [ ] **Step 3: Implement.** `syncBlocks` sets each block's frame every frame from `blockFrame`; a dart trap within `turretWarning` flashes red; enemy bullets with `look: 'dart'` draw with the `dart` shot look; minimap colour for `challenge` purple `0xb070e0`; solving plays `door`, a puff at the button, and the item banner comes on pickup as for any item.
- [ ] **Step 4: Verify in the browser** (dev build, `window.game`, shared module import): enter the challenge room of a few seeds in each orientation; screenshot traps up and down, a dart in flight, the button pressed and the chest open with the item; walk the path by keyboard once to feel the timing. `npm test`, `npm run typecheck` PASS.
- [ ] **Step 5: Commit** `feat(client): challenge rooms drawn: animated spikes, darts, button and chest`.

### Task 6: Review and release

- [ ] **Step 1:** One fresh reviewer (model fable) on the whole branch against Part 2 and this Review Focus; one fix pass with tests.
- [ ] **Step 2:** `npm test`, `npm run typecheck`, `npm run build -w client` pass.
- [ ] **Step 3:** Fast-forward `main` to `feat/challenge`, push; wait for Render to serve the new page.
- [ ] **Step 4:** Live check: a training floor shows the purple room on the minimap; walk into it; online room creation still answers.
- [ ] **Step 5:** Update project memory with the release.
