/**
 * A boss is a script: a list of attacks for each of its three stages, run one after another with a
 * rest between. An attack warns (the sprite flashes, the boss stands still), then runs for a number of
 * ticks, calling `run` every tick with how far into it the boss is. Stage 2 starts at half health and
 * stage 3 at a quarter (the `enraged` and `lastStand` flags the simulation already sets).
 */
import { ENEMY } from './constants';
import { chase } from './enemies';
import { aimOf, ring } from './patterns';
import { rand } from './rng';
import type { Nav } from './enemies';
import type { BulletLook, Enemy, Player, RoomState } from './types';

export type Stage = 1 | 2 | 3;

export interface Ctx {
  state: RoomState;
  e: Enemy;
  nav: Nav | null;
  /** Ticks into the attack, not counting its warning. */
  t: number;
  stage: Stage;
  /** Angle from the boss to the player right now. */
  aim: number;
  p: Player;
}

export interface Attack {
  name: string;
  /** Ticks of warning first: the boss stands still and flashes. */
  tele: number;
  /** Ticks it lasts after the warning, by stage. */
  dur: number | ((stage: Stage) => number);
  run: (c: Ctx) => void;
}

export interface BossScript {
  /** The colour of its bullets. */
  look: BulletLook;
  /** Walking speed between attacks, px/s (0: it stays put). */
  speed: number;
  /** Ticks it waits before its first attack. */
  first: number;
  stages: Record<Stage, { rest: number; attacks: Attack[] }>;
}

/** Ticks a boss flashes and stands still when it enters a new stage; at the end of them it roars: a slow ring. */
export const STAGE_PAUSE = 36;
const ROAR = 14;

export const stageOf = (e: Enemy): Stage => (e.lastStand ? 3 : e.enraged ? 2 : 1);

/** One tick of a scripted boss. */
export function runBoss(state: RoomState, e: Enemy, nav: Nav | null, script: BossScript): void {
  if (!e.lastStand && e.enraged && e.hp <= (e.maxHp ?? ENEMY[e.kind].hp) / 4) e.lastStand = true;
  const stage = stageOf(e);
  const scale = (ticks: number) => Math.round(ticks * (state.restScale ?? 1));
  const rests = (st: Stage) => scale(script.stages[st].rest);
  if ((e.hold ?? 0) > 0) e.hold!--;
  // The script always starts in stage 1, so a boss already below a line still gets its stage change, pause and roar.
  const bs = (e.bs ??= { i: -1, t: -1, rest: scale(script.first), stage: 1, roar: false, a: 0 });
  e.tele = 0;
  if (stage !== bs.stage) {
    // A new stage: whatever it was doing stops, it flashes where it stands, roars, and starts the new routine.
    bs.stage = stage;
    bs.i = -1;
    bs.t = -1;
    bs.rest = STAGE_PAUSE + rests(stage);
    bs.roar = true;
    e.air = false;
    e.hold = STAGE_PAUSE;
    return;
  }
  const list = script.stages[stage];
  if (bs.t < 0) {
    const pause = bs.rest - rests(stage);
    if (pause > 0) e.tele = pause;
    else if (script.speed > 0) chase(state, e, script.speed, nav);
    if (bs.roar && pause === 1) {
      bs.roar = false;
      ring(state, e, ROAR, 0, { speed: 42, look: script.look });
    }
    if (--bs.rest > 0) return;
    const n = list.attacks.length;
    bs.i = n === 1 ? 0 : bs.i < 0 ? Math.floor(rand(state) * n) : (bs.i + 1 + Math.floor(rand(state) * (n - 1))) % n;
    bs.t = 0;
    bs.a = 0;
  }
  const atk = list.attacks[bs.i];
  const dur = typeof atk.dur === 'function' ? atk.dur(stage) : atk.dur;
  if (bs.t < atk.tele) e.tele = atk.tele - bs.t;
  else atk.run({ state, e, nav, t: bs.t - atk.tele, stage, aim: aimOf(e, state.player), p: state.player });
  if (++bs.t >= atk.tele + dur) {
    bs.t = -1;
    bs.rest = rests(stage);
    e.air = false;
  }
}
