import { Room, CloseCode, ServerError, type Client } from 'colyseus';
import {
  arenaFor,
  duelStats,
  createDuel,
  duelHp,
  statusMask,
  stepDuel,
  validateBuild,
  DEFAULT_STATS,
  DUEL_SPAWN,
  FLOOR_ROOMS,
  PROTOCOL_VERSION,
  TICK_RATE,
  VERSION_MISMATCH,
  type DuelSim,
  type Input,
  matchWinner,
  type ItemId,
} from '@simplegame/shared';
import { DuelBeamState, DuelBulletState, DuelInput, DuelPlayerState, DuelState } from './DuelState.js';

/** A non-zero 32-bit seed (0 means "no floor yet" in the state). */
const randomSeed = () => ((Math.random() * (2 ** 32 - 1)) >>> 0) + 1;

export type DuelMode = 'single' | 'bo3';

export interface DuelCreateOptions {
  name?: string;
  mode?: DuelMode;
  /** Client protocol version; must equal PROTOCOL_VERSION. */
  v?: number;
  /** An invite room: kept out of the lobby list, joined only by its id (the invite link). */
  private?: boolean;
}

const COUNTDOWN_STEPS = 3;
/** A stick push smaller than this does not count as activity. */
const ACTIVE_THRESHOLD = 0.1;
/**
 * Inputs a player may have queued before the oldest are dropped unapplied. After a
 * network stall a phone delivers a burst at once; replaying it would leave that player
 * permanently behind. Dropped inputs still count as consumed, so the client reconciles.
 */
const MAX_BACKLOG = 3;

/** Phases in which a player leaving ends the match for them. */
const PLAYING = new Set(['floor', 'countdown', 'fight', 'roundOver']);

const cleanName = (name: unknown) =>
  (typeof name === 'string' ? name.trim().slice(0, 16) : '') || 'Jogador';

interface Build {
  items: ItemId[];
  died: boolean;
}

export class DuelRoom extends Room<{ state: DuelState; metadata: { host: string; mode: DuelMode }; input: DuelInput }> {
  maxClients = 2;
  state = new DuelState();
  inputs = this.defineInput(DuelInput, {
    bufferMaxSize: 64,
    sanitize: { moveX: [-1, 1], moveY: [-1, 1], aimX: [-1, 1], aimY: [-1, 1] },
  });
  /** The authoritative duel of the current round; copied into `state` after every step. */
  sim!: DuelSim;
  /** Timings. Never read from client options (a host could rig them); tests set them directly. */
  countdownMs = 3000;
  idleMs = 60000;
  reconnectS = 20;
  /**
   * An invite host waiting for their friend may leave the browser to send the link (the
   * phone suspends the page): the room keeps their seat this long.
   */
  inviteHoldS = 180;
  roundOverMs = 3000;
  /** Made from "Convidar amigo": private, and kept while its host is briefly away. */
  private invite = false;
  private lastActive = new Map<string, number>();
  private builds = new Map<string, Build>();

  messages = {
    /** Floor progress from a phone: rooms cleared, and whether the player is actually playing. */
    progress: (client: Client, msg: { cleared?: unknown; active?: unknown } = {}) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || this.state.phase !== 'floor') return;
      const cleared = Number(msg?.cleared);
      if (Number.isFinite(cleared)) p.cleared = Math.max(0, Math.min(FLOOR_ROOMS, Math.floor(cleared)));
      if (msg?.active === true) this.lastActive.set(client.sessionId, this.clock.currentTime);
    },
    /** The phone finished (or died on) this round's floor and reports its build. */
    floorDone: (client: Client, msg: { items?: unknown; died?: unknown } = {}) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || this.state.phase !== 'floor' || p.floorDone) return;
      const build: Build = { items: validateBuild(p.seed, msg?.items), died: msg?.died === true };
      this.builds.set(client.sessionId, build);
      p.items.splice(0, p.items.length, ...build.items);
      p.died = build.died;
      p.floorDone = true;
      if ([...this.state.players.values()].every((q) => q.floorDone)) this.startCountdown();
    },
    rematch: (client: Client) => {
      const p = this.state.players.get(client.sessionId);
      const everyonePresent = this.state.players.size === 2 && [...this.state.players.values()].every((q) => !q.left);
      if (!p || this.state.phase !== 'over' || !everyonePresent) return;
      p.rematch = true;
      if ([...this.state.players.values()].every((q) => q.rematch)) {
        for (const q of this.state.players.values()) q.wins = 0;
        this.state.round = 0;
        this.startRound();
      }
    },
  };

  onCreate(options: DuelCreateOptions = {}) {
    // A page from another version would play by other rules: refuse it before the room is listed.
    if (options.v !== PROTOCOL_VERSION) throw new ServerError(VERSION_MISMATCH, 'versao');
    const mode: DuelMode = options.mode === 'bo3' ? 'bo3' : 'single';
    this.state.mode = mode;
    this.setMetadata({ host: cleanName(options.name), mode });
    this.invite = options.private === true;
    if (this.invite) void this.setPrivate(true);
    this.setFixedTimestep(() => this.step(), TICK_RATE);
  }

  onAuth(_client: Client, options: { v?: unknown } = {}) {
    if (options?.v !== PROTOCOL_VERSION) throw new ServerError(VERSION_MISMATCH, 'versao');
    return true;
  }

  onJoin(client: Client, options: { name?: string } = {}) {
    const p = new DuelPlayerState();
    p.name = cleanName(options.name);
    const spawn = DUEL_SPAWN[this.state.players.size];
    p.x = spawn.x;
    p.y = spawn.y;
    p.hp = p.maxHp = DEFAULT_STATS.maxHp;
    p.speed = DEFAULT_STATS.speed;
    this.state.players.set(client.sessionId, p);
    if (this.state.players.size === 2) {
      // Locked and unlisted for good: nobody else joins this match, even after someone leaves.
      void this.lock();
      void this.setPrivate(true);
      this.startRound();
    }
  }

  onDrop(client: Client) {
    // A listed room's host who drops while waiting alone is gone: holding the seat would
    // leave a joinable room with nobody in it. An invite host is sending the link.
    const waiting = this.state.phase === 'waiting';
    if (waiting && !this.invite) return;
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = false;
    this.allowReconnection(client, waiting ? this.inviteHoldS : this.reconnectS);
  }

  onReconnect(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = true;
  }

  onLeave(client: Client, code?: number) {
    const phase = this.state.phase;
    if (PLAYING.has(phase)) {
      const p = this.state.players.get(client.sessionId);
      if (p) {
        p.left = true;
        p.connected = false;
      }
      // Leaving while the last round's result is on screen changes nothing once that round
      // decided the match.
      const decided = phase === 'roundOver' ? this.decidedWinner(this.state.roundWinner || null) : undefined;
      if (decided !== undefined) return this.finish(decided, 'ko');
      const reason = code === CloseCode.CONSENTED ? 'saiu' : 'conexao';
      // Someone who finished the floor and gave up waiting for a rival still on it is not
      // the loser: the match has no winner. Otherwise leaving forfeits.
      const other = this.otherThan(client.sessionId);
      const otherStillOnFloor = other !== null && this.state.players.get(other)?.floorDone === false;
      const waitedOut = phase === 'floor' && p?.floorDone === true && otherStillOnFloor;
      this.finish(waitedOut ? null : other, reason);
      return;
    }
    // Waiting alone, or after the match: the player is simply gone.
    this.state.players.delete(client.sessionId);
  }

  /** A new floor for each player: new seeds, builds and floor progress reset. */
  private startRound() {
    this.state.round++;
    this.state.seed = randomSeed();
    this.state.roundWinner = '';
    this.state.winner = '';
    this.state.reason = '';
    this.state.bullets.clear();
    this.state.beams.clear();
    this.builds.clear();
    const now = this.clock.currentTime;
    const used = new Set<number>();
    [...this.state.players.entries()].forEach(([id, p], i) => {
      do p.seed = randomSeed(); while (used.has(p.seed));
      used.add(p.seed);
      p.floorDone = false;
      p.died = false;
      p.cleared = 0;
      p.rematch = false;
      p.items.splice(0, p.items.length);
      p.x = DUEL_SPAWN[i].x;
      p.y = DUEL_SPAWN[i].y;
      p.hp = p.maxHp = DEFAULT_STATS.maxHp;
      p.speed = DEFAULT_STATS.speed;
      p.invuln = 0;
      this.lastActive.set(id, now);
    });
    this.state.phase = 'floor';
  }

  private startCountdown() {
    // Build the duel now, so both phones show each fighter's health and speed during
    // the countdown instead of changing at "go".
    const ids = [...this.state.players.keys()];
    const builds = ids.map((id) => this.builds.get(id) ?? { items: [], died: false });
    this.sim = createDuel(ids.map((id, i) => ({ id, stats: duelStats(this.state.players.get(id)!.seed, builds[i].items) })), arenaFor(this.state.seed), this.state.seed);
    this.sim.players.forEach((p, i) => {
      p.hp = duelHp(p.stats.maxHp, builds[i].died);
      const s = this.state.players.get(p.id)!;
      s.maxHp = p.stats.maxHp;
      s.speed = p.stats.speed;
    });
    this.syncState();
    this.state.phase = 'countdown';
    this.state.countdown = COUNTDOWN_STEPS;
    const tick = this.clock.setInterval(() => {
      if (this.state.phase !== 'countdown') return tick.clear();
      if (--this.state.countdown > 0) return;
      tick.clear();
      this.startFight();
    }, this.countdownMs / COUNTDOWN_STEPS);
  }

  /** The duel built at the countdown starts; inputs sent before it are thrown away. */
  private startFight() {
    const ids = [...this.state.players.keys()];
    const now = this.clock.currentTime;
    for (const id of ids) {
      this.inputs.get(id).clear();
      this.lastActive.set(id, now);
    }
    this.state.phase = 'fight';
    this.syncState();
  }

  private step() {
    const now = this.clock.currentTime;
    if (this.state.phase === 'floor') {
      // Only players still on their floor can idle out; a finished one is just waiting.
      const idle = [...this.state.players.entries()]
        .filter(([id, p]) => !p.floorDone && now - (this.lastActive.get(id) ?? now) > this.idleMs)
        .map(([id]) => id);
      this.forfeitIdle(idle);
      return;
    }
    if (this.state.phase !== 'fight') return;
    const inputs: Record<string, Input | undefined> = {};
    for (const id of this.state.players.keys()) {
      const buffer = this.inputs.get(id);
      if (buffer.size > MAX_BACKLOG) buffer.take(buffer.size - MAX_BACKLOG);
      const cmd = buffer.next();
      if (!cmd) continue;
      inputs[id] = { moveX: cmd.moveX, moveY: cmd.moveY, aimX: cmd.aimX, aimY: cmd.aimY };
      if ([cmd.moveX, cmd.moveY, cmd.aimX, cmd.aimY].some((v) => Math.abs(v) > ACTIVE_THRESHOLD)) {
        this.lastActive.set(id, now);
      }
    }
    stepDuel(this.sim, inputs);
    this.syncState();
    if (this.sim.over) return this.endRound(this.sim.winner);
    this.forfeitIdle([...this.state.players.keys()].filter((id) => now - (this.lastActive.get(id) ?? now) > this.idleMs));
  }

  private forfeitIdle(idle: string[]) {
    if (idle.length === 2) this.finish(null, 'inativo');
    else if (idle.length === 1) this.finish(this.otherThan(idle[0]), 'inativo');
  }

  /** Scores the round, shows its result, then plays the next floor or ends the match. */
  private endRound(winner: string | null) {
    this.state.roundWinner = winner ?? '';
    if (winner) this.state.players.get(winner)!.wins++;
    this.state.phase = 'roundOver';
    this.clock.setTimeout(() => {
      if (this.state.phase !== 'roundOver') return;
      const decided = this.decidedWinner(winner);
      if (decided !== undefined) return this.finish(decided, 'ko');
      this.startRound();
    }, this.roundOverMs);
  }

  /**
   * After a round is scored: the match winner if that round decided the match (null for
   * a tie), or undefined while the match goes on.
   */
  private decidedWinner(roundWinner: string | null): string | null | undefined {
    const wins = [...this.state.players.entries()].map(([id, p]) => [id, p.wins] as const);
    return matchWinner(this.state.mode, this.state.round, roundWinner, wins);
  }

  private finish(winner: string | null, reason: string) {
    if (this.state.phase === 'over') return;
    this.state.phase = 'over';
    this.state.winner = winner ?? '';
    this.state.reason = reason;
    const champion = winner ? this.state.players.get(winner) : undefined;
    if (champion) champion.series = Math.min(255, champion.series + 1);
  }

  private otherThan(sessionId: string): string | null {
    return [...this.state.players.keys()].find((id) => id !== sessionId) ?? null;
  }

  /** Copies the plain simulation into the synchronised schema. */
  private syncState() {
    for (const p of this.sim.players) {
      const s = this.state.players.get(p.id);
      if (!s) continue;
      s.x = p.x;
      s.y = p.y;
      s.hp = p.hp;
      s.invuln = p.invuln;
      s.shield = p.shield === 1;
      s.charge = p.charge ?? 0;
      s.armor = p.armor ?? 0;
      s.fx = statusMask(p.fx);
    }
    this.state.tick = this.sim.tick;
    const live = new Set<string>();
    for (const b of this.sim.bullets) {
      const key = String(b.id);
      live.add(key);
      let s = this.state.bullets.get(key);
      if (!s) {
        s = new DuelBulletState();
        s.owner = b.owner;
        s.radius = b.radius;
        this.state.bullets.set(key, s);
      }
      s.x = b.x;
      s.y = b.y;
    }
    for (const key of [...this.state.bullets.keys()]) {
      if (!live.has(key)) this.state.bullets.delete(key);
    }
    // Beams do not move: sent once when they appear, removed when they end.
    const shown = new Set<string>();
    for (const b of this.sim.beams) {
      const key = String(b.id);
      shown.add(key);
      if (this.state.beams.has(key)) continue;
      const s = new DuelBeamState();
      Object.assign(s, { kind: b.kind, x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2, width: b.width, owner: b.owner });
      this.state.beams.set(key, s);
    }
    for (const key of [...this.state.beams.keys()]) {
      if (!shown.has(key)) this.state.beams.delete(key);
    }
  }
}
