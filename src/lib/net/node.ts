import {
  HostGame,
  commitHash,
  emptyPrivate,
  newGameState,
  type Bet,
  type ChangeKind,
  type HostPrivate,
} from '../engine/host';
import type { Answer, GameState, Settings } from '../engine/types';
import type { QuestionBank } from '../questions';
import { randomId } from '../rng';
import { PROTOCOL, type HostMsg, type Msg, type PlayerMsg, type Transport, type TransportFactory } from './protocol';

/** Seconds without the host before the game pauses. */
export const HOST_SILENCE_MS = 15_000;
/** How long the game waits for a lost host before another phone takes over. */
export const HANDOVER_MS = 60_000;
/** Extra wait per candidate, if the first candidate doesn't take over. */
export const HANDOVER_STEP_MS = 20_000;
export const PING_MS = 5_000;
/** A joining player who sees no host for this long gets a "switch network" hint. */
export const NO_HOST_HINT_MS = 20_000;

export type Role = 'host' | 'player';
export type Status = 'connecting' | 'ok' | 'host-lost' | 'rejected' | 'closed';

export interface Me {
  id: string;
  name: string;
}

export interface MyBet extends Bet {
  tok: string;
}

/** Everything needed to resume after a reload. */
export interface Session {
  v: 1;
  roomId: string;
  secret: string;
  me: Me;
  role: Role;
  state: GameState | null;
  priv: HostPrivate | null;
  myBet: MyBet | null;
  savedAt: number;
}

export interface SessionStore {
  save(s: Session): void;
  clear(): void;
}

export interface NodeOptions {
  me: Me;
  bank: QuestionBank;
  /** Languages this phone wants question text in (own language, then the game language is added). */
  langs: () => string[];
  transport?: TransportFactory;
  store?: SessionStore;
  now?: () => number;
  /** Called once when a game's questions are drawn, so the phone can remember them. */
  onGameStart?: (qids: string[]) => void;
}

export interface Snapshot {
  state: GameState | null;
  role: Role;
  status: Status;
  rejectReason: string | null;
  me: Me;
  myBet: MyBet | null;
  /** Local clock time the current question ends, or null. */
  deadline: number | null;
  /** Local clock time the host was lost, or null. */
  hostLostAt: number | null;
  /** True once the question text for the game is loaded. */
  ready: boolean;
  /** No host found for a while: probably a network that blocks peer-to-peer. */
  noHostHint: boolean;
  roomId: string;
  secret: string;
}

export class GameNode {
  state: GameState | null = null;
  role: Role;
  host: HostGame | null = null;
  status: Status = 'connecting';
  rejectReason: string | null = null;
  myBet: MyBet | null = null;
  deadline: number | null = null;
  hostLostAt: number | null = null;
  ready = false;
  noHostHint = false;

  private t: Transport | null = null;
  private hostPeer: string | null = null;
  /** Host role: transport peer → player id. */
  private peers = new Map<string, string>();
  /** Host role: player id → last time heard from. */
  private lastSeen = new Map<string, number>();
  private lastHostMsg = 0;
  private startedAt: number;
  private tick: ReturnType<typeof setInterval> | null = null;
  private ticks = 0;
  private listeners = new Set<(s: Snapshot) => void>();
  private seenGame = '';
  private now: () => number;

  private constructor(
    private o: NodeOptions,
    public roomId: string,
    public secret: string,
    role: Role,
  ) {
    this.role = role;
    this.now = o.now ?? Date.now;
    this.startedAt = this.now();
    this.lastHostMsg = this.startedAt;
  }

  get me(): Me {
    return this.o.me;
  }

  // ---------- creation ----------

  static solo(o: NodeOptions, settings: Settings): GameNode {
    const n = new GameNode(o, '', '', 'host');
    n.adoptHost(newGameState({ mode: 'solo', host: o.me, settings }), emptyPrivate());
    n.status = 'ok';
    n.persist();
    return n;
  }

  static createGroup(o: NodeOptions, settings: Settings): GameNode {
    const n = new GameNode(o, randomId(10), randomId(16), 'host');
    n.adoptHost(newGameState({ mode: 'group', host: o.me, settings }), emptyPrivate());
    n.status = 'ok';
    n.connect();
    n.persist();
    return n;
  }

  static join(o: NodeOptions, roomId: string, secret: string): GameNode {
    const n = new GameNode(o, roomId, secret, 'player');
    n.connect();
    n.persist();
    return n;
  }

  static resume(o: NodeOptions, s: Session): GameNode {
    const n = new GameNode({ ...o, me: s.me }, s.roomId, s.secret, s.role);
    n.myBet = s.myBet;
    if (s.role === 'host' && s.state) {
      n.adoptHost(s.state, s.priv ?? emptyPrivate());
      n.status = 'ok';
      // If bets were being collected, players are asked again as they rejoin (see 'join').
      n.host!.resume(false);
    } else {
      n.state = s.state;
    }
    if (s.roomId) n.connect();
    n.loadText();
    return n;
  }

  // ---------- subscription ----------

  subscribe(cb: (s: Snapshot) => void): () => void {
    this.listeners.add(cb);
    cb(this.snapshot());
    return () => this.listeners.delete(cb);
  }

  snapshot(): Snapshot {
    return {
      // The host mutates its state in place; the UI gets a copy so every change is a new object.
      state: this.role === 'host' && this.state ? structuredClone(this.state) : this.state,
      role: this.role,
      status: this.status,
      rejectReason: this.rejectReason,
      me: this.me,
      myBet: this.myBet,
      deadline: this.deadline,
      hostLostAt: this.hostLostAt,
      ready: this.ready,
      noHostHint: this.noHostHint,
      roomId: this.roomId,
      secret: this.secret,
    };
  }

  private notify() {
    const snap = this.snapshot();
    for (const l of this.listeners) l(snap);
  }

  private persist() {
    this.o.store?.save({
      v: 1,
      roomId: this.roomId,
      secret: this.secret,
      me: this.me,
      role: this.role,
      state: this.state,
      priv: this.host?.priv ?? null,
      myBet: this.myBet,
      savedAt: this.now(),
    });
  }

  // ---------- network ----------

  private connect() {
    if (!this.o.transport || !this.roomId) return;
    const t = this.o.transport(this.roomId, this.secret);
    this.t = t;
    t.onMessage((m, from) => {
      if (this.t !== t) return;
      this.onMessage(m, from);
    });
    t.onPeerJoin((peer) => {
      if (this.t !== t) return;
      this.onPeerJoin(peer);
    });
    t.onPeerLeave((peer) => {
      if (this.t !== t) return;
      this.onPeerLeave(peer);
    });
    if (!this.tick) this.tick = setInterval(() => this.onTick(), 1000);
  }

  /** Drops and re-creates the connection, e.g. after the phone was locked. */
  reconnect() {
    if (!this.roomId || this.status === 'closed') return;
    this.t?.close();
    this.t = null;
    this.peers.clear();
    this.hostPeer = null;
    this.connect();
  }

  private send(m: Msg, to?: string) {
    this.t?.send(m, to);
  }

  private sendToHost(m: PlayerMsg) {
    if (this.hostPeer) this.send(m, this.hostPeer);
  }

  private stateMsg(kind: ChangeKind): HostMsg {
    const s = this.state!;
    return { t: 'state', kind, epoch: s.epoch, seq: s.seq, state: s, timeLeft: this.host?.timeLeft() ?? null };
  }

  private onPeerJoin(peer: string) {
    if (this.role === 'host') {
      // Tell the newcomer who the host is; a phone that thinks it is host learns otherwise.
      if (this.state) this.send(this.stateMsg('state'), peer);
    } else {
      this.send({ t: 'join', pid: this.me.id, name: this.me.name, ver: PROTOCOL }, peer);
    }
  }

  private onPeerLeave(peer: string) {
    if (this.role === 'host') {
      const pid = this.peers.get(peer);
      this.peers.delete(peer);
      if (pid && ![...this.peers.values()].includes(pid)) this.host?.setConnected(pid, false);
    } else if (peer === this.hostPeer) {
      this.hostPeer = null;
      this.loseHost();
    }
  }

  private onMessage(m: Msg, from: string) {
    if (!m || typeof m !== 'object' || typeof (m as { t?: unknown }).t !== 'string') return;
    if (m.t === 'state') return this.onState(m, from);
    if (this.role === 'host') this.onPlayerMsg(m as PlayerMsg, from);
    else this.onHostMsg(m as HostMsg, from);
  }

  // ---------- host role ----------

  private adoptHost(state: GameState, priv: HostPrivate) {
    this.role = 'host';
    this.state = state;
    this.host?.dispose();
    this.host = new HostGame(state, priv, this.o.bank, {
      changed: (kind) => this.onHostChange(kind),
      requestBets: (pids, tok) => {
        for (const [peer, pid] of this.peers) if (pids.includes(pid)) this.send({ t: 'reveal-request', tok }, peer);
      },
    }, this.now);
    this.hostPeer = null;
    this.hostLostAt = null;
    const now = this.now();
    for (const p of state.players) this.lastSeen.set(p.id, now);
  }

  private onHostChange(kind: ChangeKind) {
    const s = this.state!;
    this.deadline = this.host?.timeLeft() != null ? this.now() + this.host!.timeLeft()! : null;
    if (s.phase === 'question' && this.myBet && this.myBet.tok !== s.tok) this.myBet = null;
    if (s.mode === 'group') this.send(this.stateMsg(kind));
    this.afterState();
  }

  private onPlayerMsg(m: PlayerMsg, from: string) {
    const host = this.host;
    if (!host) return;
    if (m.t === 'join') {
      if (m.ver !== PROTOCOL) return this.send({ t: 'reject', reason: 'version' }, from);
      if (m.pid === this.me.id) return;
      const res = host.join(m.pid, String(m.name ?? '').slice(0, 24));
      if (res !== 'ok') return this.send({ t: 'reject', reason: res }, from);
      this.peers.set(from, m.pid);
      this.lastSeen.set(m.pid, this.now());
      this.send(this.stateMsg('state'), from);
      // A player who rejoins while bets are being collected still owes theirs.
      if (this.state!.collecting && host.priv.commits[m.pid] && !host.priv.bets[m.pid]) {
        this.send({ t: 'reveal-request', tok: this.state!.tok }, from);
      }
      return;
    }
    const pid = this.peers.get(from);
    if (!pid || pid !== m.pid) {
      // Unknown peer (e.g. right after a host handover): show it the state so it joins.
      if (this.state) this.send(this.stateMsg('state'), from);
      return;
    }
    this.lastSeen.set(pid, this.now());
    if (!host.player(pid)?.connected) host.setConnected(pid, true);
    switch (m.t) {
      case 'commit':
        host.commit(pid, m.tok, m.hash);
        break;
      case 'bet':
        void host.receiveBet(pid, m.tok, m.bet);
        break;
      case 'sync':
        this.send(this.stateMsg('state'), from);
        break;
      case 'ping':
        this.send({ t: 'pong', seq: this.state!.seq, epoch: this.state!.epoch }, from);
        break;
    }
  }

  // ---------- player role ----------

  private orderOf(pid: string): number {
    return this.state?.players.find((p) => p.id === pid)?.order ?? Infinity;
  }

  private onState(m: Extract<HostMsg, { t: 'state' }>, from: string) {
    const cur = this.state;
    const incoming = m.state;
    if (!incoming || incoming.v !== 1) return;
    if (this.role === 'host') {
      if (!cur || incoming.hostId === this.me.id) return;
      const theirsWins =
        incoming.epoch > cur.epoch ||
        (incoming.epoch === cur.epoch && this.orderOf(incoming.hostId) < this.orderOf(this.me.id));
      if (!theirsWins) {
        // Make sure the other phone hears about us.
        this.send(this.stateMsg('state'), from);
        return;
      }
      // Another phone is host now: become a player.
      this.host?.dispose();
      this.host = null;
      this.role = 'player';
      this.peers.clear();
    } else if (cur) {
      if (incoming.epoch < cur.epoch) return;
      if (incoming.epoch === cur.epoch) {
        if (incoming.hostId !== cur.hostId && this.orderOf(incoming.hostId) > this.orderOf(cur.hostId)) return;
        if (incoming.hostId === cur.hostId && incoming.seq < cur.seq && from === this.hostPeer) return;
      }
    }
    const newHost = from !== this.hostPeer;
    this.hostPeer = from;
    this.lastHostMsg = this.now();
    this.hostLostAt = null;
    this.noHostHint = false;
    this.state = incoming;
    this.deadline = m.timeLeft != null ? this.now() + m.timeLeft : null;
    const meIn = incoming.players.some((p) => p.id === this.me.id);
    if (this.status !== 'rejected') this.status = meIn ? 'ok' : 'connecting';
    if (newHost || !meIn) this.send({ t: 'join', pid: this.me.id, name: this.me.name, ver: PROTOCOL }, from);

    const s = incoming;
    if (s.phase === 'question') {
      if (this.myBet && this.myBet.tok !== s.tok) this.myBet = null;
      if (this.myBet && !s.locked.includes(this.me.id) && !s.collecting) {
        // Our commit was lost (host reloaded or reconnect): send it again.
        void commitHash(this.myBet.tok, this.myBet).then((hash) =>
          this.sendToHost({ t: 'commit', pid: this.me.id, tok: s.tok, hash }),
        );
      }
      if (this.myBet && s.collecting && s.locked.includes(this.me.id)) this.revealBet(s.tok);
    } else {
      this.myBet = null;
    }
    this.afterState();
  }

  private onHostMsg(m: HostMsg, from: string) {
    if (from !== this.hostPeer) return;
    this.lastHostMsg = this.now();
    switch (m.t) {
      case 'reveal-request':
        this.revealBet(m.tok);
        break;
      case 'reject':
        this.status = 'rejected';
        this.rejectReason = m.reason;
        this.notify();
        break;
      case 'pong':
        if (this.hostLostAt) {
          this.hostLostAt = null;
          this.notify();
        }
        if (this.state && (m.epoch !== this.state.epoch || m.seq > this.state.seq)) {
          this.sendToHost({ t: 'sync', pid: this.me.id });
        }
        break;
    }
  }

  private revealBet(tok: string) {
    if (!this.myBet || this.myBet.tok !== tok) return;
    const { answer, coin, salt } = this.myBet;
    this.sendToHost({ t: 'bet', pid: this.me.id, tok, bet: { answer, coin, salt } });
  }

  private loseHost() {
    if (this.role === 'host' || this.hostLostAt || this.status === 'closed') return;
    this.hostLostAt = this.now();
    this.notify();
  }

  private takeOver() {
    const s = structuredClone(this.state!);
    const old = s.players.find((p) => p.id === s.hostId);
    if (old) old.connected = false;
    s.epoch++;
    s.hostId = this.me.id;
    const me = s.players.find((p) => p.id === this.me.id);
    if (me) me.connected = true;
    this.adoptHost(s, emptyPrivate());
    this.myBet = null;
    this.status = 'ok';
    this.peers.clear();
    if (s.phase === 'question') this.host!.resume(true);
    else {
      s.seq++;
      this.onHostChange('state');
    }
  }

  // ---------- timers ----------

  private onTick() {
    this.ticks++;
    const now = this.now();
    if (this.role === 'host') {
      if (this.state?.mode !== 'group' || !this.host) return;
      for (const p of this.state.players) {
        if (p.id === this.me.id || !p.connected) continue;
        if (now - (this.lastSeen.get(p.id) ?? 0) > HOST_SILENCE_MS) this.host.setConnected(p.id, false);
      }
      return;
    }
    if (this.status === 'closed' || this.status === 'rejected') return;
    if (!this.state) {
      if (!this.noHostHint && now - this.startedAt > NO_HOST_HINT_MS) {
        this.noHostHint = true;
        this.notify();
      }
      return;
    }
    if (this.ticks % (PING_MS / 1000) === 0) this.sendToHost({ t: 'ping', pid: this.me.id });
    if (!this.hostLostAt && now - this.lastHostMsg > HOST_SILENCE_MS) this.loseHost();
    if (this.hostLostAt && this.state.phase !== 'final') {
      const waited = now - this.hostLostAt;
      const candidates = this.state.players
        .filter((p) => p.id !== this.state!.hostId && (p.connected || p.id === this.me.id))
        .sort((a, b) => a.order - b.order);
      const k = candidates.findIndex((p) => p.id === this.me.id);
      if (k >= 0 && waited >= HANDOVER_MS + k * HANDOVER_STEP_MS) this.takeOver();
      else this.notify();
    }
  }

  // ---------- after every state change ----------

  private afterState() {
    const s = this.state!;
    if (s.qids.length && this.seenGame !== s.gameId) {
      this.seenGame = s.gameId;
      this.o.onGameStart?.(s.qids);
    }
    this.loadText();
    this.persist();
    this.notify();
  }

  private loadText() {
    const s = this.state;
    if (!s) return;
    const langs = [...this.o.langs(), s.settings.lang];
    const cats = s.settings.categories;
    if (this.o.bank.manifest && this.o.bank.isLoaded(cats, langs)) {
      if (!this.ready) {
        this.ready = true;
      }
      return;
    }
    this.ready = false;
    this.o.bank.ensure(cats, langs).then(
      () => {
        if (this.state === s || this.state?.settings.categories.join() === cats.join()) {
          this.ready = true;
          this.notify();
        }
      },
      () => {},
    );
  }

  // ---------- actions from the UI ----------

  updateSettings(patch: Partial<Settings>) {
    this.host?.updateSettings(patch);
  }

  toSetup() {
    this.host?.toSetup();
  }

  backToLobby() {
    this.host?.backToLobby();
  }

  async start(seen: Set<string>): Promise<boolean> {
    if (!this.host) return false;
    const ids = await this.host.start(seen);
    return ids.length > 0;
  }

  async lockIn(answer: Answer, coin: number): Promise<boolean> {
    const s = this.state;
    if (!s || s.phase !== 'question' || s.collecting || s.locked.includes(this.me.id)) return false;
    if (Array.isArray(answer)) answer = [Number(answer[0]), Number(answer[1])];
    const bet: MyBet = { tok: s.tok, answer, coin, salt: randomId(12) };
    if (this.role === 'host') {
      const ok = this.host!.lockLocal(this.me.id, s.tok, bet);
      if (ok) this.myBet = bet;
      this.persist();
      this.notify();
      return ok;
    }
    this.myBet = bet;
    this.persist();
    this.notify();
    const hash = await commitHash(bet.tok, bet);
    this.sendToHost({ t: 'commit', pid: this.me.id, tok: bet.tok, hash });
    return true;
  }

  next() {
    this.host?.next();
  }

  playAgain() {
    this.host?.playAgain();
  }

  /** Asks the host for the full state, e.g. when the page becomes visible again. */
  sync() {
    if (this.role === 'player') this.sendToHost({ t: 'sync', pid: this.me.id });
  }

  leave() {
    this.status = 'closed';
    this.host?.dispose();
    if (this.tick) clearInterval(this.tick);
    this.tick = null;
    this.t?.close();
    this.t = null;
    this.o.store?.clear();
    this.listeners.clear();
  }

  /** Local clock time of the last message from the host. */
  get lastHeardFromHost(): number {
    return this.lastHostMsg;
  }

  /** For tests. */
  get transport(): Transport | null {
    return this.t;
  }
}
