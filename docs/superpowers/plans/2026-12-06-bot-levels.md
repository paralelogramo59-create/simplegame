# Part 4: The Computer in Three Levels Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The solo duel opponent has three levels (Fácil, Normal, Difícil); Difícil leads its shots and dodges; the player picks the level after the floor and the phone remembers it; the computer's build can hold up to 3 items.

**Architecture:** `shared/src/bot.ts` gets a `BotLevel` and a params table; Normal keeps today's numbers and random-call order exactly. Difícil adds an intercept-aim and a bullet dodge. The client end screen asks for the level and stores it.

**Tech Stack:** TypeScript, Vitest, Phaser 4.

**Spec:** `docs/superpowers/specs/2026-11-30-rooms-phases-bosses-design.md` (Part 4).

## Global Constraints

- **No protocol bump:** solo duels run only on the phone; the server never imports `bot.ts`.
- `shared` deterministic (seeded `rand(bot)` only). **Normal must equal today's bot** (same reaction 6, error 0.12, same `rand(bot)` call order): the Part 3 balance numbers were measured with Normal on both sides.
- Fácil: reaction 12 ticks, aim error ±0.35 rad, pauses between bursts. Difícil: reaction 2 ticks, intercept aim (straight for `laser`, `raio`, `botijao`), dodges shots that will pass within 12 px.
- Checked by simulation: Difícil beats Normal ≥ 65%, Normal beats Fácil ≥ 65%, a scripted circle-strafer (beats Normal > 70%) loses to Difícil > 50%.
- Player-facing text pt-BR. Branch `feat/bot-levels`; commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and the session's `Claude-Session` line.

## Review Focus

1. Fácil's burst pauses stopping a `botijao` from ever firing (the gas beam needs a held charge) → test (Task 3).
2. The preferred range ignoring the shot kind (bolt reaches 0.6× range, gas 1.5×) → ruling and test (Task 2).
3. The level lost on a restart path in `SoloScene`, or practice mode (no level) misbehaving → client test and grep (Task 5).
4. Difícil aiming at a wall when the rival is pinned → intercept clamped inside the arena (Task 2).
5. Normal drifting from today's behaviour → snapshot test (Task 1).

---

### Task 1: Levels table; Normal unchanged

**Files:** Modify `shared/src/bot.ts`; Test `shared/test/bot.test.ts`, fixture `shared/test/fixtures/bot-normal.json` (captured from the code before the refactor).

**Interfaces:** Produces `type BotLevel = 'facil' | 'normal' | 'dificil'`, `BOT_LEVELS: readonly BotLevel[]`, `createBot(seed: number, level: BotLevel = 'normal'): Bot` (`Bot.level`), `LEVEL_PARAMS: Record<BotLevel, { reaction: number; aimError: number }>`.

- [ ] **Step 1:** Failing test `Normal plays exactly as before`: for seed 5 and a scripted rival, `botInput` over 300 ticks equals the fixture.
- [ ] **Step 2–4:** Implement the table; `botInput` reads `reaction`/`aimError` from it; PASS.
- [ ] **Step 5:** Commit `feat(shared): bot levels table; Normal unchanged`.

### Task 2: Difícil

**Files:** Modify `shared/src/bot.ts`; Test `shared/test/bot.test.ts`.

**Interfaces:** Produces `interceptAim(from, target, velocity, speed, bounds): {x, y}` (pure, exported).

- [ ] **Step 1: Failing tests:** `interceptAim hits a target moving at constant speed`; `interceptAim clamps to the arena`; `interceptAim falls back to the target's position when there is no solution`; `Difícil leads a moving rival` (a duel with a scripted rival moving along a line: Difícil lands more hits than Normal); `Difícil steps out of a shot's line`; `with raio the bot sits within the bolt's reach` (Difícil).
- [ ] **Step 2–4:** Implement (velocity from the last two `seen` positions; straight aim for beams; dodge perpendicular to bullets whose closest approach in 20 ticks is < 12 px; preferred range from the shot's real reach for Difícil — Normal keeps its range rule, recorded as a ruling); PASS.
- [ ] **Step 5:** Commit `feat(shared): the hardest computer leads its shots and dodges`.

### Task 3: Fácil

- [ ] **Step 1: Failing tests:** `Fácil pauses between bursts`; `Fácil with the gas cylinder still fires a gas beam`.
- [ ] **Step 2–4:** Reaction 12, error 0.35, bursts of at least `CHARGE_TICKS` ticks (pauses never cut a charge); PASS.
- [ ] **Step 5:** Commit `feat(shared): the easy computer`.

### Task 4: Computer build up to 3 items; level simulations

**Files:** Modify `shared/src/bot.ts` (`botBuild`); Test `shared/test/bot.test.ts`, `shared/test/botlevels.test.ts`.

- [ ] **Step 1: Failing tests:** `builds with one to three items that its floor really offers`; `Difícil beats Normal at least 65%`; `Normal beats Fácil at least 65%`; `a circle-strafer beats Normal and loses to Difícil` (strafer: orbit at a fixed radius, default stats, aims at the bot's current position).
- [ ] **Step 2–4:** Implement; tune `LEVEL_PARAMS`/dodge until the numbers hold; PASS. Record the measured rates in the ledger.
- [ ] **Step 5:** Commit `feat(shared): computer builds of up to 3 items; level simulations`.

### Task 5: Client

**Files:** Create `client/src/botLevel.ts`; Modify `client/src/scenes/GameScene.ts`, `client/src/scenes/SoloScene.ts`; Test `client/test/botLevel.test.ts`.

**Interfaces:** `readBotLevel(storage): BotLevel` (bad value or throwing storage → `'normal'`), `saveBotLevel(storage, level): void`.

- [ ] **Step 1: Failing tests** with a fake storage: default `normal`; reads a saved level; ignores junk; survives a throwing storage; saves.
- [ ] **Step 2–4:** Implement; the end screen shows `Fácil` / `Normal` / `Difícil` (remembered one highlighted), then `Menu`; `SoloScene` takes `level` (default `normal`, practice untouched) and every restart path passes it on; PASS.
- [ ] **Step 5: Browser check:** pick each level, fight a few seconds, look at the aim of Difícil. Commit `feat(client): pick the computer's level after the floor`.

### Task 6: Review and release

- [ ] One fresh reviewer (model fable) against Part 4 and the Review Focus; one fix pass with tests; `npm test`, `npm run typecheck`, `npm run build -w client`; fast-forward `main`, push, live check (training loads), memory update.
