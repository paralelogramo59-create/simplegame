# Lobby and Duel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From a menu, a player creates a public duel room (choosing a mode) or joins one from a live list; when two players are in, a countdown starts and they fight a real-time 1v1 on the server, with their own movement predicted on the phone; the match ends by knockout or forfeit.

**Architecture:** The duel rules are plain TypeScript in `shared` (`stepDuel`), reusing the floor's movement and firing code. The Colyseus `DuelRoom` keeps a plain `DuelSim`, consumes one input per player per fixed 30 Hz step with `defineInput` + `setFixedTimestep`, runs `stepDuel`, and copies the result into its schema. The built-in `LobbyRoom` with realtime listing feeds the room list. The client predicts its own movement with `Predict.reconciler` (step = the shared `applyMove`) and smooths the opponent and bullets with `lerp`.

**Tech Stack:** Colyseus 0.18 (`defineInput`, `setFixedTimestep`, `LobbyRoom`, `enableRealtimeListing`, `Predict`), `@colyseus/testing`, Phaser 4.2, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-13-roguelike-duel-design.md` (build-order step 4; match flow points 1, 2, 5, 6).

## Global Constraints

- Player-facing text in Brazilian Portuguese.
- `shared` imports nothing from Phaser, Colyseus, the DOM or Node; same fixed step (30 Hz) on server and client.
- The server is authoritative for the duel: clients send only input; inputs are sanitised to [-1, 1] on the server.
- Public lobby: anyone can create; anyone can join an open room; a room leaves the list when it has two players.
- Forfeit: 60 s without input, or a disconnect without return within the reconnection window, loses the match.
- Server tests use a real in-process Colyseus server (`@colyseus/testing`), never mocks.
- Out of scope here (step 5): the floor before the duel, builds/item check, best-of-3 rounds, rematch. Both modes are selectable and listed now; both play one duel.
- Work on branch `feat/lobby-duel`. No push.

## Review Focus

1. A third player taps a room in the list just as it fills: the join fails with a clear message and the two players' match is unaffected.
2. A player's phone locks mid-duel and comes back within 20 s: they continue; after 20 s they lose by forfeit and the other player sees why.
3. Malformed input on the wire (NaN, 127): the server clamps it; the player cannot move faster than their speed.
4. The host leaves while waiting alone: the room disappears from the list.
5. Both players are knocked out on the same tick: the match ends as a draw, not a crash or a stuck fight.

---

## File Structure

```
shared/src/sim.ts          export applyMove, fireShots, moveBullets (refactor, no behaviour change)
shared/src/duel.ts         DuelSim, createDuel, stepDuel, DUEL_SPAWN
shared/test/duel.test.ts
server/src/rooms/DuelState.ts   schema: DuelState, DuelPlayer, DuelBullet, DuelInput
server/src/rooms/DuelRoom.ts
server/src/app.config.ts        lobby + duel (realtime listing); MatchRoom removed
server/test/DuelRoom.test.ts    (replaces MatchRoom.test.ts)
client/src/net.ts               shared Client, lobby join, room list helpers
client/src/lobby.ts             pure: openRooms, roomLabel, makeNickname
client/src/scenes/MenuScene.ts  nickname, create buttons, live list, "Treinar"
client/src/scenes/DuelScene.ts  waiting, countdown, fight, result
client/test/lobby.test.ts
```

---

### Task 1: Shared duel rules

**Files:** Modify `shared/src/sim.ts`, `shared/src/index.ts`. Create `shared/src/duel.ts`, `shared/test/duel.test.ts`.

**Interfaces:**
- Refactor out of `sim.ts`, behaviour unchanged (all existing tests pass untouched):
  `applyMove(p: { x: number; y: number }, input: Input, speed: number): void` (sanitise, move, clamp to walls);
  `fireShots(state: { nextId: number }, p: Player, input: Input, stats: Stats, out: Bullet[]): void` (cooldown + multi-shot);
  `moveBullets(bullets: Bullet[]): Bullet[]`.
- `DUEL_SPAWN: [{ x: 40, y: 72 }, { x: 200, y: 72 }]`.
- `interface DuelPlayer extends Player { id: string; stats: Stats }`; `interface DuelBullet extends Bullet { owner: string }`.
- `interface DuelSim { tick: number; players: DuelPlayer[]; bullets: DuelBullet[]; nextId: number; over: boolean; winner: string | null }`.
- `createDuel(players: { id: string; stats: Stats }[]): DuelSim`: player i at `DUEL_SPAWN[i]`, full hp.
- `stepDuel(sim: DuelSim, inputs: Record<string, Input | undefined>): void`: if `over`, only `tick++`. Otherwise each living player with an input moves (`applyMove`) and fires (`fireShots`, bullets tagged with `owner`); bullets move; a bullet touching a player other than its owner (centre distance < `bullet.radius + PLAYER_RADIUS`) is removed and, if that player's `invuln === 0`, deals `bullet.damage` and sets `invuln = INVULN_TICKS`; invuln counts down; when any player reaches hp 0, `over = true` and `winner` is the other player's id, or `null` when both are at 0 (draw).

- [ ] **Step 1: Failing tests** (`duel.test.ts`): players start at the spawns with full hp; an input moves only its own player; a shot from player A travelling right hits B and costs `damage`, a second during invulnerability costs nothing; a bullet never hits its owner; B at 1 hp hit → `over`, `winner = A`; both at 1 hp hit on the same tick → `over`, `winner = null`; after `over`, inputs change nothing; `applyMove` with NaN or oversized input behaves like the floor (no teleport, no speed-up).
- [ ] **Step 2–4:** FAIL, refactor + implement, PASS (all shared tests).
- [ ] **Step 5: Commit** `feat(shared): duel rules`.

---

### Task 2: Duel room and lobby on the server

**Files:** Create `server/src/rooms/DuelState.ts`, `server/src/rooms/DuelRoom.ts`, `server/test/DuelRoom.test.ts`. Modify `server/src/app.config.ts`. Delete `server/src/rooms/MatchRoom.ts`, `server/src/rooms/MatchState.ts`, `server/test/MatchRoom.test.ts`.

**Interfaces:**
- Schema (`schema()` builder): `DuelInput { moveX, moveY, aimX, aimY: float32 }`; `DuelPlayerState { name: string, x, y, hp, maxHp: float32, invuln: uint8, speed: float32, connected: boolean }`; `DuelBulletState { x, y: float32, owner: string }`; `DuelState { phase: string ('waiting'|'countdown'|'fight'|'over'), countdown: uint8, winner: string, reason: string, players: map(DuelPlayerState), bullets: map(DuelBulletState) }`.
- Room name `"duel"`, registered with `.enableRealtimeListing()`; `"lobby"` is `defineRoom(LobbyRoom)`.
- Create options `{ name: string; mode: 'single' | 'bo3'; countdownMs?: number; idleMs?: number; reconnectS?: number }` (the last three exist so tests can shorten real waits; defaults 3000, 60000, 20). Metadata `{ host: name, mode }`.
- `maxClients = 2`. Join options `{ name: string }`; names trimmed to 16 chars, default `'Jogador'`.
- When the second player joins: `setPrivate(true)` (leaves the lobby list), phase `countdown` with `countdown` 3→1 once per second (`clock`), then `fight`: `createDuel` with `DEFAULT_STATS` for both (builds come in step 5).
- `inputs = defineInput(DuelInput, { bufferMaxSize: 64, sanitize: { moveX: [-1,1], moveY: [-1,1], aimX: [-1,1], aimY: [-1,1] } })`; `setFixedTimestep(step, TICK_RATE)`. Each step in `fight`: `next()` one input per player, `stepDuel`, copy players (x, y, hp, invuln) and bullets (add/update/remove by id) into the schema; on `over` set phase `over`, `winner` (session id or `''` for draw), `reason = 'ko'`.
- Idle: a player whose consumed inputs are all within 0.1 of zero for `idleMs` during `fight` forfeits: phase `over`, other player wins, `reason = 'inativo'`.
- `onDrop`: `allowReconnection(client, reconnectS)`, `connected = false`. `onReconnect`: `connected = true`. `onLeave` during `countdown`/`fight`: the other player wins, `reason = 'saiu'`. An empty room disposes (default).

- [ ] **Step 1: Load the `colyseus` skill**; re-read `references/netcode.md` §"Server Input & Fixed Timestep".
- [ ] **Step 2: Failing tests** (`DuelRoom.test.ts`, real server via `boot`): metadata shows host and mode; a lobby client filtered on `duel` receives the room in `"rooms"`; second join → room private, phase `countdown`, then `fight` (`countdownMs: 50`); a third client is refused; an input with `moveX = 1` moves that player right and not the other; `moveX = 127` moves no faster than speed; KO set up through the room's sim ends with phase `over`, `reason 'ko'` and the right winner; consented leave during `fight` → other wins with `reason 'saiu'`; `idleMs: 300` with no input → `reason 'inativo'`; host alone leaving → room disposed.
- [ ] **Step 3–4:** FAIL, implement, PASS.
- [ ] **Step 5: Commit** `feat(server): duel room and lobby`.

---

### Task 3: Menu and room list

**Files:** Create `client/src/lobby.ts`, `client/test/lobby.test.ts`, `client/src/scenes/MenuScene.ts`. Modify `client/src/net.ts`, `client/src/main.ts`, `client/src/scenes/GameScene.ts`.

**Interfaces:**
- `lobby.ts` (pure): `openRooms(list: RoomAvailable[]): RoomAvailable[]` keeps `name === 'duel'`, `clients < maxClients`, not `locked`, sorted by `clients` desc then roomId; `roomLabel(r): string` → `` `Sala de ${host} · ${mode === 'bo3' ? 'Melhor de 3' : '1 rodada'}` ``; `makeNickname(rand: () => number): string` → one of a fixed cute pt-BR list plus a number 10–99 (e.g. `Elfa 42`).
- `net.ts`: one shared `Client` (`getClient()`), `serverUrl` kept; `watchLobby(onList, onOffline): Promise<() => void>` joins `"lobby"` with `filter: { name: 'duel' }`, keeps the list from `"rooms"`, `"+"`, `"-"`, returns a leave function.
- `MenuScene` (first scene after boot): title, nickname (stored in localStorage when available, wrapped in try/catch), buttons `Criar sala · 1 rodada`, `Criar sala · Melhor de 3`, `Treinar sozinho` (starts `GameScene`), the open-room list with an `Entrar` button each, `Servidor offline` when the lobby cannot be reached. `GameScene`'s end screen and a back button return to the menu.
- The old `"match"` connection in `main.ts` is removed.

- [ ] **Step 1: Failing tests** for `openRooms`, `roomLabel`, `makeNickname` (deterministic for a fixed rand; within the list format).
- [ ] **Step 2: Implement; tests pass; type-check.**
- [ ] **Step 3: Commit** `feat(client): menu and live room list`.

---

### Task 4: Duel scene with prediction

**Files:** Create `client/src/scenes/DuelScene.ts`. Modify `client/src/scenes/MenuScene.ts`, `client/src/main.ts`.

**Interfaces:**
- `DuelScene` receives `{ create: { mode } }` or `{ join: roomId }` plus the nickname; creates/joins `"duel"`; shows `Esperando oponente...` while `phase === 'waiting'`, a big `3, 2, 1` during `countdown`, then the arena.
- Prediction: `Predict.get(room, { mode: 'lerp', delay: 100 })`; `attachAll('players', { fields: ['x','y'] })`; `attachAll('bullets', { fields: ['x','y'] })`; `input = room.input()`; `predict.reconciler(me, { input, fields: ['x','y'], step: (ctx, s, cmd) => applyMove(s, cmd, me.speed) })`. Each frame: `n = predict.tick(now)`; for each of `n`: stage the current stick/keyboard input on `input.data` and `input.send()`; then draw every player and bullet at `predict.value(entity, 'x'|'y')`.
- Sprites: own player the elf, opponent `knight_m` (idle/run anims, added in `BootScene`), name tags above heads, hearts for both (own top-left, opponent top-right), bullets as orbs (own warm, opponent purple).
- `room.onDrop` → overlay `Reconectando...`; `onReconnect` hides it; `onLeave` with `FAILED_TO_RECONNECT` → result `Conexão perdida`.
- Result screen on `phase === 'over'`: `Você venceu!` / `Você perdeu` / `Empate`, plus the reason line (`ko`: none; `saiu`: `O oponente saiu`; `inativo`: `Oponente inativo` or `Você ficou inativo`), and `toque para voltar` → leaves the room and returns to the menu.
- Joining a room that filled meanwhile → back to the menu with `Sala cheia`.

- [ ] **Step 1: Implement; type-check; full test suite.**
- [ ] **Step 2: Browser check with two browser sessions:** A creates `1 rodada`; B sees it in the list and joins; both see the countdown; A's input moves A on both screens; A shoots B down; A sees `Você venceu!`, B `Você perdeu`; the room is gone from the list; a third session tapping a full room gets `Sala cheia`. Record what was seen.
- [ ] **Step 3: Commit** `feat(client): real-time duel with prediction`.
