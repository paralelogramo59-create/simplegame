# Own Floors and Item Choice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each player plays their own floor every round, chooses 1 of 2 items in the item room, and the server validates each build against that player's own floor; old clients are refused with a reload notice.

**Architecture:** `shared` keeps generating floors from a seed; the item room now holds two pickups that share a `choice` group and the boss drops the pool's third item. The server stores one floor seed per player in `DuelPlayerState.seed` and validates `floorDone` against it. A `PROTOCOL_VERSION` sent in join options is checked in `DuelRoom.onAuth`.

**Tech Stack:** TypeScript, Vitest, Colyseus 0.18 (`@colyseus/testing`), Phaser 4.

**Spec:** `docs/superpowers/specs/2026-11-29-content-and-match-design.md` (Part 1 and "Release").

## Global Constraints

- Player-facing text in Brazilian Portuguese.
- `shared` stays deterministic: seeded RNG only, no `Math.random`, no wall clock.
- The server never trusts a reported build: unreachable, duplicate or extra items are dropped (modify, never reject).
- Server tests run against the real Colyseus test server (`@colyseus/testing`), never mocks.
- No new runtime dependencies.
- Work on branch `feat/content-and-match`; merge to `main` only after the whole-branch review.
- Every existing flow keeps working: lobby, rematch, best of 3, forfeits, reconnection.

## Review Focus

1. A player who drops during the floor and reconnects must get the same floor seed back (their floor continues) — Task 3 test.
2. Best of 3 round 2 and a rematch must give each player a new seed, different from the other player's — Task 3 test.
3. A client reporting both item-room choices keeps only the first one reported — Task 2 test.
4. Leaving the item room without taking anything and coming back still shows both choices — Task 1 test.
5. A client without the current version (old page still open) is refused with the reload notice and leaves no ghost room in the lobby list — Task 3 test.

---

### Task 1: Item room offers a choice of two

**Files:**
- Modify: `shared/src/types.ts` (`Pickup`, `FloorLayout.items` doc comment)
- Modify: `shared/src/floorSim.ts` (`createFloor`, `dropRewards`, `collectPickups`)
- Test: `shared/test/floorSim.test.ts`

**Interfaces:**
- Produces: `Pickup.choice?: number` — pickups with the same `choice` value are alternatives; taking one removes the others.
- Produces: `FloorLayout.items` meaning: `[0]` and `[1]` are the item-room choices, `[2]` is the boss reward (still the full seeded pool, all distinct).
- Constants (in `floorSim.ts`): `ITEM_CHOICE_DX = 40` — choices sit at `x = ROOM_W/2 ∓ 40`, `y = ROOM_H/2`; both get `choice: 1`.

- [ ] **Step 1: Update and add tests in `shared/test/floorSim.test.ts`**

Replace the single-item expectations (lines ~106, ~143) and the boss item (lines ~153, ~167) with:

```ts
it('puts two item choices in the item room', () => {
  const f = createFloor(SEED);
  enterRoom(f, f.layout.itemRoomId, null);
  expect(f.room.pickups.map((p) => [p.kind, p.item, p.x, p.y, p.choice])).toEqual([
    ['item', f.layout.items[0], 80, 72, 1],
    ['item', f.layout.items[1], 160, 72, 1],
  ]);
});
it('taking one choice removes the other, for good', () => {
  const f = createFloor(SEED);
  enterRoom(f, f.layout.itemRoomId, null);
  f.room.player.x = 160; f.room.player.y = 72;
  stepFloor(f, IDLE);
  expect(f.items).toEqual([f.layout.items[1]]);
  expect(f.room.pickups.filter((p) => p.kind === 'item')).toEqual([]);
  enterRoom(f, f.layout.startId, null);
  enterRoom(f, f.layout.itemRoomId, null);
  expect(f.room.pickups.filter((p) => p.kind === 'item')).toEqual([]);
});
it('keeps both choices when the player leaves without taking one', () => {
  const f = createFloor(SEED);
  enterRoom(f, f.layout.itemRoomId, null);
  enterRoom(f, f.layout.startId, null);
  enterRoom(f, f.layout.itemRoomId, null);
  expect(f.room.pickups.filter((p) => p.kind === 'item').map((p) => p.item)).toEqual(f.layout.items.slice(0, 2));
});
// boss reward: replace layout.items[1] with layout.items[2] in the existing boss-drop tests
```

Use the file's existing helpers for `SEED`/`IDLE` (or the names it already uses).

- [ ] **Step 2: Run** `npx vitest run --root shared test/floorSim.test.ts` — Expected: the new and updated tests FAIL.

- [ ] **Step 3: Implement** in `floorSim.ts`: `createFloor` saves the two choice pickups for the item room; `dropRewards` drops `layout.items[2]`; `collectPickups` removes every other pickup sharing a taken item's `choice`. Add `choice?: number` to `Pickup` and update the `FloorLayout.items` comment.

- [ ] **Step 4: Run** `npx vitest run --root shared` — Expected: all shared tests PASS.

- [ ] **Step 5: Commit** `feat(shared): item room offers a choice of two items`

### Task 2: Build validation for the choice

**Files:**
- Modify: `shared/src/build.ts`
- Test: `shared/test/build.test.ts`

**Interfaces:**
- Produces: `reachableItems(seed: number): ItemId[]` = `generateFloor(seed).items.slice(0, 3)` (two choices, then the boss item).
- Produces: `validateBuild(seed: number, items: unknown): ItemId[]` — keeps, in reported order, reachable strings not already kept, with **at most one** of `items[0]`/`items[1]` (the first one reported wins); non-array → `[]`.

- [ ] **Step 1: Rewrite `shared/test/build.test.ts`'s reachable/validate cases**

```ts
const [choiceA, choiceB, bossItem] = reachableItems(SEED);
it('is the two item-room choices and the boss item', () => {
  expect(reachableItems(SEED)).toEqual(generateFloor(SEED).items.slice(0, 3));
});
it('keeps one choice and the boss item, in pickup order', () => {
  expect(validateBuild(SEED, [bossItem, choiceB])).toEqual([bossItem, choiceB]);
});
it('keeps only the first of the two choices', () => {
  expect(validateBuild(SEED, [choiceA, choiceB, bossItem])).toEqual([choiceA, bossItem]);
  expect(validateBuild(SEED, [choiceB, choiceA])).toEqual([choiceB]);
});
it('never keeps more than two items', () => {
  expect(validateBuild(SEED, [choiceA, choiceB, bossItem, choiceA, bossItem])).toHaveLength(2);
});
```

Keep the existing "unknown/duplicate/non-string" and "not an array" cases, using an item outside `slice(0, 3)` as the unreachable one.

- [ ] **Step 2: Run** `npx vitest run --root shared test/build.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** the two functions above in `build.ts`.
- [ ] **Step 4: Run** `npx vitest run --root shared` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(shared): validate builds with one item-room choice`

### Task 3: Server: a floor seed per player, version check

**Files:**
- Modify: `shared/src/constants.ts` (version constants), `shared/src/index.ts` if needed
- Modify: `server/src/rooms/DuelState.ts` (`DuelPlayerState.seed`)
- Modify: `server/src/rooms/DuelRoom.ts` (`startRound`, `floorDone`, `onAuth`)
- Test: `server/test/DuelRoom.test.ts`

**Interfaces:**
- Consumes: `validateBuild`, `reachableItems` (Task 2).
- Produces: `PROTOCOL_VERSION = 2` and `VERSION_MISMATCH = 4100` exported from `shared/src/constants.ts`.
- Produces: `DuelPlayerState.seed: t.uint32().default(0)` — that player's floor seed for the current round. `DuelState.seed` stays the round seed (used to tell rounds apart and, in Part 3, to pick the arena).
- Produces: `DuelRoom.onAuth(client, options)` throws `new ServerError(VERSION_MISMATCH, 'versao')` when `options?.v !== PROTOCOL_VERSION`.
- `startRound()` gives every player a fresh random uint32 seed, distinct from each other; `floorDone` validates with the sender's own `p.seed`.

- [ ] **Step 1: Update helpers and add tests in `server/test/DuelRoom.test.ts`**

Every `connectTo(room, { name })` passes `v: PROTOCOL_VERSION`; every `reachableItems(room.state.seed)` becomes `reachableItems(room.state.players.get(<sender>.sessionId)!.seed)`. New tests:

```ts
it('gives each player their own floor seed every round', async () => {
  const { room, a, b } = await floorRoom('bo3');
  const seedA = room.state.players.get(a.sessionId)!.seed;
  const seedB = room.state.players.get(b.sessionId)!.seed;
  expect(seedA).not.toBe(0); expect(seedB).not.toBe(0); expect(seedA).not.toBe(seedB);
  await finishFloors(room, a, b);
  await knockOut(room, a, b);
  await until(() => room.state.phase === 'floor');
  expect(room.state.players.get(a.sessionId)!.seed).not.toBe(seedA);
  expect(room.state.players.get(a.sessionId)!.seed).not.toBe(room.state.players.get(b.sessionId)!.seed);
});
it("validates each build against that player's own floor", async () => {
  const { room, a, b } = await floorRoom();
  const onlyOnB = reachableItems(room.state.players.get(b.sessionId)!.seed)
    .find((id) => !reachableItems(room.state.players.get(a.sessionId)!.seed).includes(id))!;
  a.send('floorDone', { items: [onlyOnB], died: false });
  await until(() => room.state.players.get(a.sessionId)!.floorDone);
  expect([...room.state.players.get(a.sessionId)!.items]).toEqual([]);
});
it('keeps the floor seed of a player who drops during the floor and returns', async () => {
  // as 'lets a player who drops during the floor come back…': record b's seed before the drop, expect it unchanged after reconnect
});
it('refuses a client of another version, with no room left listed', async () => {
  await expect(colyseus.sdk.create('duel', { name: 'Velho', mode: 'single', v: 1 })).rejects.toMatchObject({ code: VERSION_MISMATCH });
  await sleep(300);
  expect(await matchMaker.query({ name: 'duel' })).toHaveLength(0);
});
it('refuses a joiner without a version', async () => {
  const room = await colyseus.createRoom<DuelRoom>('duel', { name: 'Ana', mode: 'single' });
  await expect(colyseus.connectTo(room, { name: 'Bia' })).rejects.toMatchObject({ code: VERSION_MISMATCH });
});
```

(Two random floors can share items, so `onlyOnB` may not exist: in that case use any item outside `reachableItems(a's seed)`; the assertion is the same.)

- [ ] **Step 2: Run** `npx vitest run --root server` — Expected: new tests FAIL; others may fail until helpers and code agree.
- [ ] **Step 3: Implement** the constants, schema field, `startRound` seeds, `floorDone` validation by `p.seed`, and `onAuth` (load the `colyseus` skill first for the 0.18 `onAuth`/`ServerError` API).
- [ ] **Step 4: Run** `npx vitest run --root server` three times — Expected: all PASS every time.
- [ ] **Step 5: Commit** `feat(server): own floor seed per player and a protocol version check`

### Task 4: Client: own floor, choice labels, version notice

**Files:**
- Modify: `client/src/scenes/DuelScene.ts` (join/create options; floor launch seed)
- Modify: `client/src/match.ts` (`joinErrorNotice`)
- Modify: `client/src/scenes/GameScene.ts` (labels under item choices)
- Test: `client/test/match.test.ts`

**Interfaces:**
- Consumes: `PROTOCOL_VERSION`, `VERSION_MISMATCH` (Task 3); `Pickup.choice` (Task 1); `DuelPlayerState.seed` (Task 3).
- `client.create('duel', { name, mode, v: PROTOCOL_VERSION })` and `client.joinById(id, { name, v: PROTOCOL_VERSION })`.
- The online floor launches with `seed: <my player's state>.seed`; round identity (`doneSeed`, `shownSeed`) keeps using `state.seed`.
- `joinErrorNotice(error, joining)` returns `'Nova versão do jogo. Recarregue a página.'` when `error.code === VERSION_MISMATCH` (checked before the other rules).
- Choice labels: every item pickup with `choice` gets a UI-layer text below it: `ITEMS[id].name` on the first line, `ITEMS[id].text` on the second, 18 px, centred at world `(x, y + 14)`, word-wrapped to 300 UI px; created and destroyed with the pickup's sprite.

- [ ] **Step 1: Add to `client/test/match.test.ts`**

```ts
it('asks to reload when the server runs a newer version', () => {
  expect(joinErrorNotice(Object.assign(new Error('versao'), { code: VERSION_MISMATCH }), true)).toBe('Nova versão do jogo. Recarregue a página.');
  expect(joinErrorNotice(Object.assign(new Error('versao'), { code: VERSION_MISMATCH }), false)).toBe('Nova versão do jogo. Recarregue a página.');
});
```

- [ ] **Step 2: Run** `npx vitest run --root client test/match.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** the notice, the join options, the floor seed, and the labels.
- [ ] **Step 4: Run** `npm test --workspaces` and `npm run typecheck --workspaces` — Expected: all PASS, no type errors.
- [ ] **Step 5: Browser check** (local server + dev client, two sessions, 844×390): both reach the floor; the two floors differ (compare `floor.layout.rooms` length/positions or a screenshot of each minimap); in the item room both items show their name and description; taking one removes the other; the results screen lists the taken item. Record what was seen.
- [ ] **Step 6: Commit** `feat(client): own floors, item choice labels, reload notice for old pages`

### Task 5: Release Part 1

Runs after the whole-branch review and the fix pass, once `feat/content-and-match` is merged into `main` (local fast-forward).

- [ ] **Step 1:** `git push origin main` — Render redeploys the server. Wait until `curl -s https://simplegame-nt0r.onrender.com/` answers `Colyseus <version>` and a `create` with the old version is refused (`curl` the matchmake route is not enough; check with the deployed client in Step 3).
- [ ] **Step 2:** Build and deploy the client exactly as in the project memory: `VITE_SERVER_URL=https://simplegame-nt0r.onrender.com npm run build -w client`, then `npx -y netlify-cli deploy --prod --no-build --dir "C:/Users/willi/Desktop/jogo/client/dist" --site 753b453f-476f-434a-877d-cf25e81a6856 --filter @simplegame/client` (never an unscoped deploy: the home folder is linked to another site).
- [ ] **Step 3:** On the live site, two browser sessions: create, join, reach two different floors, item room shows the two labelled choices. Record what was seen.
