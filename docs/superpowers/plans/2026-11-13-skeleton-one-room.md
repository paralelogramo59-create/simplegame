# Skeleton and One Room Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A phone opens the game over Wi-Fi, connects to the local server, and plays one room: move, shoot, four chasing enemies, hearts, win and lose.

**Architecture:** npm workspaces with `shared` (engine-free fixed-step simulation), `server` (Colyseus room that only counts connected players for now) and `client` (Phaser 4 draws the simulation and feeds it input). The room runs entirely on the client in this plan; the server connection only proves the pipeline.

**Tech Stack:** TypeScript 7, Phaser 4.2, Vite 8, Colyseus 0.18 (`colyseus`, `@colyseus/sdk`, `@colyseus/schema` 5, `@colyseus/tools`, `@colyseus/testing`), Vitest 5, tsx.

**Spec:** `docs/superpowers/specs/2026-11-13-roguelike-duel-design.md` (build-order steps 1 and 2).

## Global Constraints

- All player-facing text is Brazilian Portuguese.
- Landscape only. Canvas is 256x144, pixel art, scaled to fit.
- `shared` imports nothing from Phaser, Colyseus, the DOM or Node.
- Simulation runs at 30 ticks per second. No `Math.random()` or wall-clock time inside `shared`; randomness comes from the seeded generator.
- No database. No accounts.
- Only CC0 art. Every pack's license file is committed next to its assets.
- Original names for everything; no content from an existing game.
- Server tests run against a real in-process Colyseus server (`@colyseus/testing`), never a mock.
- TypeScript `strict` in every package.
- Work on branch `feat/skeleton-one-room`. Never commit to `main`.
- Before writing any Room, Schema or SDK code, load the `colyseus` skill. Before writing Phaser code, load the matching Phaser skill (`game-setup-and-config`, `scenes`, `scale-and-responsive`, `input-keyboard-mouse-touch`, `sprites-and-images`, `loading-assets`).

## Review Focus

1. A malformed input (NaN, or a stick vector longer than 1) reaches `step`: the player must not teleport or speed up. Pinned in Task 1.
2. The browser tab is hidden for a while and returns with a huge frame delta: the game must not run hundreds of ticks at once. Pinned in Task 4.
3. A third client tries to join a full room: it is refused and the two players already inside are unaffected. Pinned in Task 5.
4. The phone is held in portrait: the game pauses and asks for rotation instead of rendering a tiny unplayable strip. Pinned in Task 7.
5. The server is unreachable: the room is still playable and the screen says the server is offline. Pinned in Task 8.

---

## File Structure

```
package.json                     workspaces, root scripts
tsconfig.base.json               shared compiler options
shared/
  package.json  tsconfig.json  vitest.config.ts
  src/constants.ts               tick rate, room size, radii, default stats
  src/types.ts                   Input, Stats, Player, Enemy, Bullet, RoomState
  src/rng.ts                     seeded generator
  src/sim.ts                     createRoom, step
  src/stepper.ts                 fixed-step accumulator
  src/index.ts                   re-exports
  test/movement.test.ts  shooting.test.ts  combat.test.ts  stepper.test.ts
server/
  package.json  tsconfig.json  vitest.config.ts
  src/index.ts                   listen
  src/app.config.ts              defineServer
  src/rooms/MatchRoom.ts         room with a players map
  src/rooms/MatchState.ts        schema
  test/MatchRoom.test.ts
client/
  package.json  tsconfig.json  vite.config.ts  index.html
  public/assets/tiny-dungeon/    tilemap_packed.png, License.txt
  src/main.ts                    Phaser game config
  src/scenes/BootScene.ts        asset loading
  src/scenes/GameScene.ts        runs and draws one room
  src/input/stick.ts             pure stick maths
  src/input/TouchSticks.ts       two floating sticks
  src/input/keyboard.ts          WASD and arrows to Input
  src/orientation.ts             portrait check
  src/net.ts                     server URL and connection
  test/stick.test.ts  orientation.test.ts  net.test.ts
```

---

### Task 1: Workspace and player movement

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `.gitignore`
- Create: `shared/package.json`, `shared/tsconfig.json`, `shared/vitest.config.ts`
- Create: `shared/src/constants.ts`, `shared/src/types.ts`, `shared/src/sim.ts`, `shared/src/index.ts`
- Test: `shared/test/movement.test.ts`

**Interfaces:**
- Produces (`shared/src/constants.ts`):
  `TICK_RATE = 30`, `DT = 1 / 30`, `TILE = 16`, `ROOM_COLS = 15`, `ROOM_ROWS = 9`, `ROOM_W = 240`, `ROOM_H = 144`, `PLAYER_RADIUS = 5`,
  `DEFAULT_STATS: Stats = { maxHp: 6, speed: 70, damage: 1, fireDelay: 10, shotSpeed: 140, range: 90 }` (speed and shotSpeed in px/s, fireDelay in ticks, range in px).
- Produces (`shared/src/types.ts`):
  ```ts
  export interface Input { moveX: number; moveY: number; aimX: number; aimY: number }
  export interface Stats { maxHp: number; speed: number; damage: number; fireDelay: number; shotSpeed: number; range: number }
  export interface Player { x: number; y: number; hp: number; fireCooldown: number; invuln: number }
  export interface Enemy { id: number; kind: 'chaser'; x: number; y: number; hp: number }
  export interface Bullet { id: number; x: number; y: number; vx: number; vy: number; ttl: number }
  export interface RoomState { tick: number; player: Player; enemies: Enemy[]; bullets: Bullet[]; nextId: number; cleared: boolean }
  ```
- Produces (`shared/src/sim.ts`): `createRoom(seed: number, stats: Stats): RoomState` and `step(state: RoomState, input: Input, stats: Stats): void` (mutates `state`, advances one tick). In this task `createRoom` returns a room with no enemies and the player at the centre `(120, 72)` with `hp = stats.maxHp`.
- The outer ring of tiles is wall. The player's centre stays within `[TILE + PLAYER_RADIUS, ROOM_W - TILE - PLAYER_RADIUS]` on x and the same rule on y.
- Package name `@simplegame/shared`, `"type": "module"`, exports `./src/index.ts` directly (no build step; Vite and tsx both read TypeScript).

- [ ] **Step 1: Create branch and workspace files**

```bash
git checkout -b feat/skeleton-one-room
```

Root `package.json`: `"private": true`, `"workspaces": ["shared", "server", "client"]`, scripts `"test": "npm test --workspaces --if-present"`. `tsconfig.base.json`: `strict`, `target` ES2022, `module` ESNext, `moduleResolution` Bundler, `noEmit`. `.gitignore`: `node_modules`, `dist`. `shared` dev dependencies: `vitest@^5`, `typescript@^7`. Script `"test": "vitest run"`.

- [ ] **Step 2: Write the failing tests**

```ts
// shared/test/movement.test.ts
import { describe, it, expect } from 'vitest';
import { createRoom, step, DEFAULT_STATS, TILE, PLAYER_RADIUS, ROOM_W } from '../src/index';

const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const run = (s: ReturnType<typeof createRoom>, input: typeof idle, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, input, DEFAULT_STATS);
};

describe('player movement', () => {
  it('starts at the room centre with full health', () => {
    const s = createRoom(1, DEFAULT_STATS);
    expect(s.player).toMatchObject({ x: 120, y: 72, hp: 6 });
  });
  it('moves speed px per second', () => {
    const s = createRoom(1, DEFAULT_STATS);
    run(s, { ...idle, moveX: 1 }, 30);
    expect(s.player.x).toBeCloseTo(190, 3);
    expect(s.tick).toBe(30);
  });
  it('does not move faster on a diagonal', () => {
    const s = createRoom(1, DEFAULT_STATS);
    run(s, { ...idle, moveX: 1, moveY: 1 }, 15);
    expect(Math.hypot(s.player.x - 120, s.player.y - 72)).toBeCloseTo(35, 3);
  });
  it('keeps a partial stick push proportional', () => {
    const s = createRoom(1, DEFAULT_STATS);
    run(s, { ...idle, moveX: 0.5 }, 30);
    expect(s.player.x).toBeCloseTo(155, 3);
  });
  it('stops at the wall', () => {
    const s = createRoom(1, DEFAULT_STATS);
    run(s, { ...idle, moveX: 1 }, 300);
    expect(s.player.x).toBe(ROOM_W - TILE - PLAYER_RADIUS);
  });
  it('treats NaN and oversized input as safe values', () => {
    const s = createRoom(1, DEFAULT_STATS);
    run(s, { moveX: NaN, moveY: Infinity, aimX: 0, aimY: 0 }, 30);
    expect(s.player).toMatchObject({ x: 120, y: 72 });
    run(s, { ...idle, moveX: 50 }, 30);
    expect(s.player.x).toBeCloseTo(190, 3);
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npm install && npm test -w shared`
Expected: FAIL, `createRoom` is not exported.

- [ ] **Step 4: Implement constants, types, `createRoom` and movement in `step`**

Sanitise the move vector first: any non-finite component becomes 0; if the vector's length exceeds 1, scale it to length 1. Then `x += moveX * stats.speed * DT`, same for y, then clamp to the wall bounds. Increment `state.tick`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test -w shared`
Expected: 6 passed.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tsconfig.base.json .gitignore shared
git commit -m "feat(shared): workspace and player movement"
```

---

### Task 2: Shooting and bullets

**Files:**
- Modify: `shared/src/constants.ts`, `shared/src/sim.ts`
- Test: `shared/test/shooting.test.ts`

**Interfaces:**
- Consumes: `createRoom`, `step`, `Bullet`, `DEFAULT_STATS` from Task 1.
- Produces: `BULLET_RADIUS = 2`. Aim `(0, 0)` means "not firing". A bullet spawns at the player's position with velocity `normalise(aim) * stats.shotSpeed` and `ttl = Math.round(stats.range / stats.shotSpeed * TICK_RATE)` ticks (19 with default stats). After firing, `player.fireCooldown = stats.fireDelay`. Bullets get `id = state.nextId++`.
- Order inside `step`: move player, fire, move bullets, remove bullets.

- [ ] **Step 1: Write the failing tests**

```ts
// shared/test/shooting.test.ts
import { describe, it, expect } from 'vitest';
import { createRoom, step, DEFAULT_STATS, DT } from '../src/index';

const aimRight = { moveX: 0, moveY: 0, aimX: 1, aimY: 0 };
const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };

describe('shooting', () => {
  it('does not fire without aim', () => {
    const s = createRoom(1, DEFAULT_STATS);
    step(s, idle, DEFAULT_STATS);
    expect(s.bullets).toHaveLength(0);
  });
  it('fires one bullet at shot speed in the aim direction', () => {
    const s = createRoom(1, DEFAULT_STATS);
    step(s, aimRight, DEFAULT_STATS);
    expect(s.bullets).toHaveLength(1);
    expect(s.bullets[0]).toMatchObject({ vx: 140, vy: 0, y: 72 });
    expect(s.bullets[0].x).toBeCloseTo(120 + 140 * DT, 3);
  });
  it('fires at the same speed whatever the aim stick length', () => {
    const s = createRoom(1, DEFAULT_STATS);
    step(s, { ...idle, aimX: 0.3, aimY: 0.4 }, DEFAULT_STATS);
    expect(Math.hypot(s.bullets[0].vx, s.bullets[0].vy)).toBeCloseTo(140, 3);
  });
  it('waits fireDelay ticks between shots', () => {
    const s = createRoom(1, DEFAULT_STATS);
    const before = s.nextId;
    for (let i = 0; i < 10; i++) step(s, aimRight, DEFAULT_STATS);
    expect(s.nextId).toBe(before + 1);
    step(s, aimRight, DEFAULT_STATS);
    expect(s.nextId).toBe(before + 2);
  });
  it('removes a bullet after its range', () => {
    const s = createRoom(1, DEFAULT_STATS);
    step(s, aimRight, DEFAULT_STATS);
    for (let i = 0; i < 19; i++) step(s, idle, DEFAULT_STATS);
    expect(s.bullets).toHaveLength(0);
  });
  it('removes a bullet that reaches a wall', () => {
    const s = createRoom(1, DEFAULT_STATS);
    s.player.x = 215;
    step(s, aimRight, DEFAULT_STATS);
    for (let i = 0; i < 3; i++) step(s, idle, DEFAULT_STATS);
    expect(s.bullets).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -w shared`
Expected: the six shooting tests FAIL; movement tests still pass.

- [ ] **Step 3: Implement firing and bullets in `step`**

Sanitise the aim vector the same way as the move vector. Decrement `fireCooldown` toward 0 each tick before the fire check. A bullet is removed when `ttl` reaches 0 or its centre leaves `[TILE + BULLET_RADIUS, ROOM_W - TILE - BULLET_RADIUS]` (and the same on y).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -w shared`
Expected: 12 passed.

- [ ] **Step 5: Commit**

```bash
git add shared
git commit -m "feat(shared): shooting and bullets"
```

---

### Task 3: Enemies, damage and room clear

**Files:**
- Create: `shared/src/rng.ts`
- Modify: `shared/src/constants.ts`, `shared/src/sim.ts`, `shared/src/index.ts`
- Test: `shared/test/combat.test.ts`

**Interfaces:**
- Consumes: everything from Tasks 1 and 2.
- Produces (`shared/src/rng.ts`): `createRng(seed: number): () => number` returning floats in `[0, 1)`; mulberry32.
- Produces (constants): `ENEMY_RADIUS = 6`, `CHASER_SPEED = 35`, `CHASER_HP = 3`, `ENEMY_COUNT = 4`, `CONTACT_DAMAGE = 1`, `INVULN_TICKS = 30`, `SPAWN_MIN_DISTANCE = 48`.
- `createRoom(seed, stats)` now places `ENEMY_COUNT` chasers at seeded positions inside the walls, each at least `SPAWN_MIN_DISTANCE` from the player. Enemy ids come from `nextId`. `cleared` is `false` while any enemy lives.
- Order inside `step`: move player, fire, move bullets, bullet-enemy hits, move enemies, enemy-player contact, set `cleared`.
- Once `player.hp` is 0, `step` only increments `tick`.

- [ ] **Step 1: Write the failing tests**

```ts
// shared/test/combat.test.ts
import { describe, it, expect } from 'vitest';
import { createRoom, step, createRng, DEFAULT_STATS } from '../src/index';

const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const aimRight = { ...idle, aimX: 1 };
const lone = (x: number, y: number, hp = 3) => {
  const s = createRoom(1, DEFAULT_STATS);
  s.enemies = [{ id: 99, kind: 'chaser', x, y, hp }];
  return s;
};

describe('rng', () => {
  it('repeats for the same seed and differs for another', () => {
    const a = createRng(7), b = createRng(7), c = createRng(8);
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect([c(), c(), c()]).not.toEqual(xs);
    xs.forEach((x) => { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); });
  });
});

describe('room setup', () => {
  it('spawns four chasers away from the player, the same for the same seed', () => {
    const a = createRoom(5, DEFAULT_STATS), b = createRoom(5, DEFAULT_STATS), c = createRoom(6, DEFAULT_STATS);
    expect(a.enemies).toHaveLength(4);
    expect(a.enemies).toEqual(b.enemies);
    expect(a.enemies).not.toEqual(c.enemies);
    for (const e of a.enemies) {
      expect(Math.hypot(e.x - 120, e.y - 72)).toBeGreaterThanOrEqual(48);
      expect(e.hp).toBe(3);
    }
    expect(a.cleared).toBe(false);
  });
});

describe('combat', () => {
  it('moves a chaser toward the player at chaser speed', () => {
    const s = lone(200, 72);
    for (let i = 0; i < 30; i++) step(s, idle, DEFAULT_STATS);
    expect(s.enemies[0].x).toBeCloseTo(165, 3);
  });
  it('damages the enemy and consumes the bullet on a hit', () => {
    const s = lone(140, 72);
    for (let i = 0; i < 4; i++) step(s, i === 0 ? aimRight : idle, DEFAULT_STATS);
    expect(s.enemies[0].hp).toBe(2);
    expect(s.bullets).toHaveLength(0);
  });
  it('removes an enemy at zero health and clears the room', () => {
    const s = lone(140, 72, 1);
    for (let i = 0; i < 4; i++) step(s, i === 0 ? aimRight : idle, DEFAULT_STATS);
    expect(s.enemies).toHaveLength(0);
    expect(s.cleared).toBe(true);
  });
  it('hurts the player on contact, then grants invulnerability', () => {
    const s = lone(125, 72);
    step(s, idle, DEFAULT_STATS);
    expect(s.player.hp).toBe(5);
    for (let i = 0; i < 29; i++) step(s, idle, DEFAULT_STATS);
    expect(s.player.hp).toBe(5);
    step(s, idle, DEFAULT_STATS);
    step(s, idle, DEFAULT_STATS);
    expect(s.player.hp).toBe(4);
  });
  it('freezes the room when the player is dead', () => {
    const s = lone(125, 72);
    s.player.hp = 1;
    step(s, idle, DEFAULT_STATS);
    expect(s.player.hp).toBe(0);
    const before = structuredClone(s.enemies);
    step(s, { ...idle, moveX: 1, aimX: 1 }, DEFAULT_STATS);
    expect(s.player.x).toBe(120);
    expect(s.enemies).toEqual(before);
    expect(s.bullets).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -w shared`
Expected: combat and rng tests FAIL; earlier tests pass.

- [ ] **Step 3: Implement `createRng`, enemy spawning and the combat steps**

A bullet hits an enemy when their centres are closer than `BULLET_RADIUS + ENEMY_RADIUS`; each bullet hits at most one enemy. An enemy touches the player when centres are closer than `ENEMY_RADIUS + PLAYER_RADIUS`; a touch applies `CONTACT_DAMAGE` only when `player.invuln` is 0, then sets `invuln = INVULN_TICKS`. `invuln` counts down each tick. A chaser stops moving when it is touching the player. Spawn positions: draw from the rng until the distance rule holds.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -w shared`
Expected: all shared tests pass. The Task 1 and 2 tests still pass because their bullets and movement never reach a seeded enemy; if one does, change that test's seed, not the simulation.

- [ ] **Step 5: Commit**

```bash
git add shared
git commit -m "feat(shared): chasers, damage and room clear"
```

---

### Task 4: Fixed-step accumulator

**Files:**
- Create: `shared/src/stepper.ts`
- Modify: `shared/src/index.ts`
- Test: `shared/test/stepper.test.ts`

**Interfaces:**
- Produces: `createStepper(): (deltaMs: number) => number`. Each call adds `deltaMs` to an internal accumulator and returns how many whole ticks (of `1000 / TICK_RATE` ms) to run now. `MAX_STEPS_PER_FRAME = 5`; when more are due, it returns 5 and drops the remaining backlog.

- [ ] **Step 1: Write the failing tests**

```ts
// shared/test/stepper.test.ts
import { describe, it, expect } from 'vitest';
import { createStepper } from '../src/index';

describe('stepper', () => {
  it('runs one tick per 33.34 ms', () => {
    const s = createStepper();
    expect(s(33.34)).toBe(1);
  });
  it('carries the remainder to the next frame', () => {
    const s = createStepper();
    expect(s(16.7)).toBe(0);
    expect(s(16.7)).toBe(1);
  });
  it('runs several ticks for a slow frame', () => {
    const s = createStepper();
    expect(s(100.1)).toBe(3);
  });
  it('caps a huge delta at 5 ticks and drops the backlog', () => {
    const s = createStepper();
    expect(s(60000)).toBe(5);
    expect(s(1)).toBe(0);
  });
  it('ignores negative and NaN deltas', () => {
    const s = createStepper();
    expect(s(-50)).toBe(0);
    expect(s(NaN)).toBe(0);
    expect(s(33.34)).toBe(1);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -w shared`
Expected: stepper tests FAIL, `createStepper` is not exported.

- [ ] **Step 3: Implement `createStepper`**

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -w shared`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add shared
git commit -m "feat(shared): fixed-step accumulator"
```

---

### Task 5: Server with a two-player room

**Files:**
- Create: `server/package.json`, `server/tsconfig.json`, `server/vitest.config.ts`
- Create: `server/src/index.ts`, `server/src/app.config.ts`, `server/src/rooms/MatchRoom.ts`, `server/src/rooms/MatchState.ts`
- Test: `server/test/MatchRoom.test.ts`

**Interfaces:**
- Produces: a Colyseus server on port 2567 exposing room name `"match"`. `MatchRoom` has `maxClients = 2`. State: `MatchState { players: map(PlayerState) }`, `PlayerState { connected: boolean }` (default `true`), keyed by `sessionId`. A player is added in `onJoin` and removed in `onLeave`.
- Produces: `server/src/app.config.ts` has a named export `server` and the same as default export.
- Scripts: `"dev": "tsx watch src/index.ts"`, `"test": "vitest run"`.
- Dependencies: `colyseus@^0.18`, `@colyseus/tools@^0.18`, `@colyseus/schema@^5`. Dev: `@colyseus/testing@^0.18`, `@colyseus/sdk@^0.18`, `tsx`, `vitest`, `typescript`.

- [ ] **Step 1: Load the `colyseus` skill** and read `references/room.md § "Defining a Room"` and the unit-testing page `https://docs.colyseus.io/tools/unit-testing.md`. Use the 0.18 shapes: `defineServer`, `defineRoom`, `schema()` with `t.*` builders, `state = new MatchState()`.

- [ ] **Step 2: Write the failing test**

```ts
// server/test/MatchRoom.test.ts
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { boot, type ColyseusTestServer } from '@colyseus/testing';
import app from '../src/app.config';

describe('MatchRoom', () => {
  let colyseus: ColyseusTestServer;
  beforeAll(async () => { colyseus = await boot(app); });
  afterAll(async () => { await colyseus.shutdown(); });
  beforeEach(async () => { await colyseus.cleanup(); });

  it('tracks each player that joins', async () => {
    const room = await colyseus.createRoom('match', {});
    const a = await colyseus.connectTo(room);
    const b = await colyseus.connectTo(room);
    await room.waitForNextPatch();
    expect(room.state.players.size).toBe(2);
    expect(room.state.players.get(a.sessionId)?.connected).toBe(true);
    expect(room.state.players.has(b.sessionId)).toBe(true);
  });

  it('removes a player that leaves', async () => {
    const room = await colyseus.createRoom('match', {});
    const a = await colyseus.connectTo(room);
    const b = await colyseus.connectTo(room);
    await a.leave();
    await room.waitForNextPatch();
    expect(room.state.players.size).toBe(1);
    expect(room.state.players.has(b.sessionId)).toBe(true);
  });

  it('refuses a third player and keeps the first two', async () => {
    const room = await colyseus.createRoom('match', {});
    await colyseus.connectTo(room);
    await colyseus.connectTo(room);
    await expect(colyseus.connectTo(room)).rejects.toThrow();
    expect(room.state.players.size).toBe(2);
  });
});
```

If the 0.18 testing API names differ from these (`boot`, `createRoom`, `connectTo`, `waitForNextPatch`, `cleanup`, `shutdown`), follow the documentation page from Step 1 and keep the three assertions.

- [ ] **Step 3: Run test to verify it fails**

Run: `npm install && npm test -w server`
Expected: FAIL, cannot resolve `../src/app.config`.

- [ ] **Step 4: Implement the state, room, app config and entry point**

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test -w server`
Expected: 3 passed.

- [ ] **Step 6: Verify the server starts**

Run: `npm run dev -w server`
Expected: a log line saying it listens on port 2567. Stop it.

- [ ] **Step 7: Commit**

```bash
git add server package-lock.json
git commit -m "feat(server): two-player match room"
```

---

### Task 6: Client draws and runs the room (keyboard)

**Files:**
- Create: `client/package.json`, `client/tsconfig.json`, `client/vite.config.ts`, `client/index.html`
- Create: `client/src/main.ts`, `client/src/scenes/BootScene.ts`, `client/src/scenes/GameScene.ts`, `client/src/input/keyboard.ts`
- Create: `client/public/assets/tiny-dungeon/tilemap_packed.png`, `client/public/assets/tiny-dungeon/License.txt`

**Interfaces:**
- Consumes: `createRoom`, `step`, `createStepper`, `DEFAULT_STATS`, `RoomState`, `Input`, room constants from `@simplegame/shared`.
- Produces (`client/src/input/keyboard.ts`): `readKeyboard(keys): Input`. WASD moves, arrow keys aim; each axis is -1, 0 or 1.
- Produces: `GameScene` holds `state: RoomState`, a stepper, and a `getInput(): Input` hook that Task 7 extends. Each frame: `n = stepper(delta)`, then `step(state, input, DEFAULT_STATS)` n times, then sync sprites to state.
- Game config: 256x144, `pixelArt: true`, scale mode FIT with centre both, background `#1b1420`. The room (240x144) is drawn with an 8 px offset on x.
- Scripts: `"dev": "vite --host"`, `"build": "vite build"`, `"test": "vitest run"`. Dependencies: `phaser@^4.2`, `@simplegame/shared`. Dev: `vite@^8`, `vitest`, `typescript`.

- [ ] **Step 1: Get the art**

Download Kenney "Tiny Dungeon" from `https://kenney.nl/assets/tiny-dungeon`. Copy `Tilemap/tilemap_packed.png` and `License.txt` into `client/public/assets/tiny-dungeon/`. Confirm the license file says CC0. Open the image and note the frame indexes chosen for: floor, wall, player, chaser, bullet, full heart, half heart, empty heart. Record them as named constants at the top of `BootScene.ts`.

- [ ] **Step 2: Load the Phaser skills** `game-setup-and-config`, `scenes`, `scale-and-responsive`, `loading-assets`, `sprites-and-images`.

- [ ] **Step 3: Implement the client**

`BootScene` loads the tilemap as a spritesheet (16x16 frames; check the pack's spacing) and starts `GameScene`. `GameScene.create` builds the floor and wall tiles once, creates the room with `createRoom(Date.now() >>> 0, DEFAULT_STATS)`, and keeps one sprite per player, enemy and bullet keyed by id (create on first sight, destroy when the id disappears).

- [ ] **Step 4: Verify in a desktop browser**

Run: `npm install && npm run dev -w client`. Open the printed local URL.
Expected, checked by screenshot with the `webapp-testing` or `agent-browser` skill:
- A walled room fills the window, crisp pixels, no blur.
- WASD moves the character; it stops at walls.
- Arrow keys fire bullets that vanish at range.
- Four enemies chase the player and die after three hits.
- No errors in the browser console.

- [ ] **Step 5: Commit**

```bash
git add client package-lock.json
git commit -m "feat(client): render and run one room with keyboard"
```

---

### Task 7: Touch sticks and portrait guard

**Files:**
- Create: `client/src/input/stick.ts`, `client/src/input/TouchSticks.ts`, `client/src/orientation.ts`
- Modify: `client/src/scenes/GameScene.ts`
- Test: `client/test/stick.test.ts`, `client/test/orientation.test.ts`

**Interfaces:**
- Produces (`stick.ts`): `stickVector(originX: number, originY: number, pointerX: number, pointerY: number, radius: number): { x: number; y: number }`. Offset divided by `radius`; length under `DEAD_ZONE = 0.15` returns `{0, 0}`; length over 1 is scaled to 1.
- Produces (`orientation.ts`): `isPortrait(width: number, height: number): boolean`, true when `height > width`.
- Produces (`TouchSticks.ts`): `class TouchSticks { constructor(scene: Phaser.Scene); read(): { moveX, moveY, aimX, aimY } }`. A touch that starts on the left half of the screen creates the move stick at that point; on the right half, the aim stick. Each stick follows one pointer id until that pointer is released, then returns to zero. `STICK_RADIUS = 24` game pixels. Each stick draws a translucent base and knob.
- `GameScene.getInput()` returns the touch input when any stick is active, otherwise the keyboard input.
- While `isPortrait(window.innerWidth, window.innerHeight)` is true, `GameScene` skips simulation steps and shows the text `Gire o celular` centred.

- [ ] **Step 1: Write the failing tests**

```ts
// client/test/stick.test.ts
import { describe, it, expect } from 'vitest';
import { stickVector } from '../src/input/stick';

describe('stickVector', () => {
  it('is zero at the origin', () => {
    expect(stickVector(50, 50, 50, 50, 24)).toEqual({ x: 0, y: 0 });
  });
  it('is zero inside the dead zone', () => {
    expect(stickVector(50, 50, 53, 50, 24)).toEqual({ x: 0, y: 0 });
  });
  it('is proportional inside the radius', () => {
    const v = stickVector(50, 50, 62, 50, 24);
    expect(v.x).toBeCloseTo(0.5, 5);
    expect(v.y).toBe(0);
  });
  it('is clamped to length 1 outside the radius', () => {
    const v = stickVector(50, 50, 350, 450, 24);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1, 5);
    expect(v.x).toBeCloseTo(0.6, 5);
    expect(v.y).toBeCloseTo(0.8, 5);
  });
});
```

```ts
// client/test/orientation.test.ts
import { describe, it, expect } from 'vitest';
import { isPortrait } from '../src/orientation';

describe('isPortrait', () => {
  it('is true for a tall screen', () => { expect(isPortrait(390, 844)).toBe(true); });
  it('is false for a wide screen', () => { expect(isPortrait(844, 390)).toBe(false); });
  it('is false for a square screen', () => { expect(isPortrait(500, 500)).toBe(false); });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -w client`
Expected: FAIL, modules not found.

- [ ] **Step 3: Load the Phaser skill `input-keyboard-mouse-touch`, then implement `stickVector`, `isPortrait`, `TouchSticks` and the `GameScene` changes**

Call `this.input.addPointer(1)` so two touches are tracked. Use pointer positions in game coordinates, not page coordinates.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -w client`
Expected: 7 passed.

- [ ] **Step 5: Verify in the browser with touch emulation**

With `npm run dev -w client` running, open the page in a mobile-emulated viewport (844x390) using `agent-browser` or `webapp-testing`.
Expected: touching the left half shows a stick and moves the character; touching the right half fires. Switching the viewport to 390x844 shows `Gire o celular` and the enemies stop moving.

- [ ] **Step 6: Commit**

```bash
git add client
git commit -m "feat(client): touch sticks and portrait guard"
```

---

### Task 8: Hearts, win, lose and server status

**Files:**
- Create: `client/src/net.ts`
- Modify: `client/src/scenes/GameScene.ts`, `client/package.json`
- Test: `client/test/net.test.ts`

**Interfaces:**
- Consumes: room `"match"` and `MatchState.players` from Task 5.
- Produces (`net.ts`): `serverUrl(envUrl: string | undefined, hostname: string): string`, returning `envUrl` when it is a non-empty string, otherwise `` `http://${hostname}:2567` ``. Also `connect(onCount: (n: number) => void, onOffline: () => void): Promise<void>`, which joins or creates `"match"` and reports `players.size` on every change. The env value comes from `import.meta.env.VITE_SERVER_URL`.
- HUD, top-left: three hearts showing `player.hp` out of 6 in half-heart steps. Top-right: `Online: N/2` or `Servidor offline`.
- When `state.cleared`: show `Sala limpa!`, and a tap or any key starts a new room with a new seed.
- When `player.hp` is 0: show `Você perdeu`, same restart.
- Feedback: the player sprite blinks while `invuln > 0`; an enemy flashes white for 3 frames when hit; the camera shakes 80 ms at intensity 0.004 when the player is hurt.
- Add dependency `@colyseus/sdk@^0.18` to the client.

- [ ] **Step 1: Write the failing test**

```ts
// client/test/net.test.ts
import { describe, it, expect } from 'vitest';
import { serverUrl } from '../src/net';

describe('serverUrl', () => {
  it('uses the configured URL when present', () => {
    expect(serverUrl('https://jogo.example.org', '192.168.0.10')).toBe('https://jogo.example.org');
  });
  it('falls back to the page host on port 2567', () => {
    expect(serverUrl(undefined, '192.168.0.10')).toBe('http://192.168.0.10:2567');
    expect(serverUrl('', 'localhost')).toBe('http://localhost:2567');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -w client`
Expected: FAIL, `../src/net` not found.

- [ ] **Step 3: Load the `colyseus` skill (client section) and the `game-feel` skill, then implement `net.ts`, the HUD, the end states and the feedback**

`connect` must never throw into the scene: any failure to join, and any later `onLeave`, calls `onOffline`. The room keeps running either way.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test --workspaces`
Expected: every test in `shared`, `server` and `client` passes.

- [ ] **Step 5: Verify the server status both ways**

Start `npm run dev -w server` and `npm run dev -w client`. Open the client in two browser tabs.
Expected: both show `Online: 2/2`. Close one tab: the other shows `Online: 1/2`.
Stop the server and reload the client.
Expected: `Servidor offline`, and the room is fully playable.

- [ ] **Step 6: Verify the end states**

Expected: taking six hits shows `Você perdeu`; killing all four enemies shows `Sala limpa!`; a tap restarts with enemies in different positions.

- [ ] **Step 7: Commit**

```bash
git add client package-lock.json
git commit -m "feat(client): hearts, end states and server status"
```

---

### Task 9: Play on the phone (owner checkpoint)

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Write the run instructions in `README.md`**

Sections: what the game is (two lines), requirements (Node version in use), `npm install`, `npm run dev -w server`, `npm run dev -w client`, how to open it on a phone (same Wi-Fi, the "Network" URL Vite prints), `npm test`, and the art credit (Kenney Tiny Dungeon, CC0).

- [ ] **Step 2: Open the game on the owner's phone**

Run both dev servers. The owner opens the Network URL on a phone on the same Wi-Fi. If the page does not load, allow Node through the Windows firewall for private networks (ports 5173 and 2567).
Expected: `Online: 1/2`, both sticks work at the same time, the game holds a steady frame rate.

- [ ] **Step 3: Collect the owner's feedback**

Ask the owner how movement speed, fire rate, stick size and enemy speed feel. Tuning changes go in `shared/src/constants.ts` and `client/src/input/TouchSticks.ts`; update any test whose expected numbers change.

- [ ] **Step 4: Commit and stop**

```bash
git add README.md
git commit -m "docs: run instructions"
```

Do not push or open a pull request without the owner's go-ahead. The next plan (the floor) is written after this checkpoint.
