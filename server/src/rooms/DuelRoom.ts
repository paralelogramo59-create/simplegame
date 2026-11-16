import { Room, CloseCode, type Client } from 'colyseus';
import {
  createDuel,
  stepDuel,
  DEFAULT_STATS,
  DUEL_SPAWN,
  TICK_RATE,
  type DuelSim,
  type Input,
} from '@simplegame/shared';
import { DuelBulletState, DuelInput, DuelPlayerState, DuelState } from './DuelState.js';

export type DuelMode = 'single' | 'bo3';

export interface DuelCreateOptions {
  name?: string;
  mode?: DuelMode;
  /** The next three exist so tests can shorten real waits. */
  countdownMs?: number;
  idleMs?: number;
  reconnectS?: number;
}

const COUNTDOWN_STEPS = 3;
/** A stick push smaller than this does not count as activity. */
const ACTIVE_THRESHOLD = 0.1;

const cleanName = (name: unknown) =>
  (typeof name === 'string' ? name.trim().slice(0, 16) : '') || 'Jogador';

export class DuelRoom extends Room<{ state: DuelState; metadata: { host: string; mode: DuelMode }; input: DuelInput }> {
  maxClients = 2;
  state = new DuelState();
  inputs = this.defineInput(DuelInput, {
    bufferMaxSize: 64,
    sanitize: { moveX: [-1, 1], moveY: [-1, 1], aimX: [-1, 1], aimY: [-1, 1] },
  });
  /** The authoritative duel; copied into `state` after every step. */
  sim!: DuelSim;
  private countdownMs = 3000;
  private idleMs = 60000;
  private reconnectS = 20;
  private lastActive = new Map<string, number>();

  onCreate(options: DuelCreateOptions = {}) {
    this.countdownMs = options.countdownMs ?? this.countdownMs;
    this.idleMs = options.idleMs ?? this.idleMs;
    this.reconnectS = options.reconnectS ?? this.reconnectS;
    this.setMetadata({ host: cleanName(options.name), mode: options.mode === 'bo3' ? 'bo3' : 'single' });
    this.setFixedTimestep((ctx) => this.step(ctx.tick), TICK_RATE);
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
    if (this.state.players.size === 2) this.startCountdown();
  }

  onDrop(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = false;
    this.allowReconnection(client, this.reconnectS);
  }

  onReconnect(client: Client) {
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = true;
  }

  onLeave(client: Client, code?: number) {
    const phase = this.state.phase;
    if (phase === 'countdown' || phase === 'fight') {
      this.finish(this.otherThan(client.sessionId), code === CloseCode.CONSENTED ? 'saiu' : 'conexao');
    }
    if (phase === 'waiting') this.state.players.delete(client.sessionId);
  }

  private startCountdown() {
    this.setPrivate(true);
    this.state.phase = 'countdown';
    this.state.countdown = COUNTDOWN_STEPS;
    const tick = this.clock.setInterval(() => {
      if (this.state.phase !== 'countdown') return tick.clear();
      if (--this.state.countdown > 0) return;
      tick.clear();
      this.startFight();
    }, this.countdownMs / COUNTDOWN_STEPS);
  }

  private startFight() {
    const ids = [...this.state.players.keys()];
    this.sim = createDuel(ids.map((id) => ({ id, stats: DEFAULT_STATS })));
    const now = this.clock.currentTime;
    for (const id of ids) this.lastActive.set(id, now);
    this.state.phase = 'fight';
    this.syncState();
  }

  private step(_tick: number) {
    if (this.state.phase !== 'fight') return;
    const now = this.clock.currentTime;
    const inputs: Record<string, Input | undefined> = {};
    for (const id of this.state.players.keys()) {
      const cmd = this.inputs.get(id).next();
      if (!cmd) continue;
      inputs[id] = { moveX: cmd.moveX, moveY: cmd.moveY, aimX: cmd.aimX, aimY: cmd.aimY };
      if ([cmd.moveX, cmd.moveY, cmd.aimX, cmd.aimY].some((v) => Math.abs(v) > ACTIVE_THRESHOLD)) {
        this.lastActive.set(id, now);
      }
    }
    stepDuel(this.sim, inputs);
    this.syncState();
    if (this.sim.over) return this.finish(this.sim.winner, 'ko');
    const idle = [...this.state.players.keys()].filter((id) => now - (this.lastActive.get(id) ?? now) > this.idleMs);
    if (idle.length === 2) this.finish(null, 'inativo');
    else if (idle.length === 1) this.finish(this.otherThan(idle[0]), 'inativo');
  }

  private finish(winner: string | null, reason: string) {
    if (this.state.phase === 'over') return;
    this.state.phase = 'over';
    this.state.winner = winner ?? '';
    this.state.reason = reason;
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
    }
    const live = new Set<string>();
    for (const b of this.sim.bullets) {
      const key = String(b.id);
      live.add(key);
      let s = this.state.bullets.get(key);
      if (!s) {
        s = new DuelBulletState();
        s.owner = b.owner;
        this.state.bullets.set(key, s);
      }
      s.x = b.x;
      s.y = b.y;
    }
    for (const key of [...this.state.bullets.keys()]) {
      if (!live.has(key)) this.state.bullets.delete(key);
    }
  }
}
