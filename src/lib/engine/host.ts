import type { QuestionBank } from '../questions';
import { randomId, sha256 } from '../rng';
import { forfeitCoin, isValidAnswer, makePool, scoreRound, spendCoin, type BetEntry } from './rules';
import { selectQuestions } from './select';
import type { Answer, GameState, Player, Settings } from './types';
import { MAX_PLAYERS, PLAYER_COLORS } from './types';

export interface Bet {
  answer: Answer;
  coin: number;
  salt: string;
}

/** Host-only data: never sent to other phones. */
export interface HostPrivate {
  /** Bet hashes by player id, for the current question. */
  commits: Record<string, string>;
  /** Verified bets by player id, for the current question. */
  bets: Record<string, Bet>;
  /** Host clock time the current question ends, or null without a timer. */
  deadlineAt: number | null;
}

/** Kinds of state change; they map to the message names in the spec. */
export type ChangeKind = 'lobby' | 'start' | 'question' | 'locked' | 'result' | 'end' | 'state';

export interface HostIO {
  changed(kind: ChangeKind): void;
  /** Ask these players to send the bets they committed to. */
  requestBets(pids: string[], tok: string): void;
}

/** How long the host waits for committed bets after asking for them. */
export const COLLECT_TIMEOUT_MS = 5000;

export function commitText(tok: string, bet: Bet): string {
  return JSON.stringify([tok, bet.answer, bet.coin, bet.salt]);
}

export function commitHash(tok: string, bet: Bet): Promise<string> {
  return sha256(commitText(tok, bet));
}

export function defaultSettings(lang: string, categories: string[], solo: boolean): Settings {
  return { categories, length: 10, lang, timer: solo ? 0 : 30, penalty: false };
}

export function newGameState(opts: {
  mode: 'solo' | 'group';
  host: { id: string; name: string };
  settings: Settings;
}): GameState {
  return {
    v: 1,
    mode: opts.mode,
    gameId: randomId(10),
    epoch: 0,
    seq: 0,
    hostId: opts.host.id,
    phase: opts.mode === 'solo' ? 'setup' : 'lobby',
    settings: opts.settings,
    players: [
      { id: opts.host.id, name: opts.host.name, color: 0, order: 0, connected: true, coins: [], score: 0 },
    ],
    qids: [],
    index: 0,
    tok: '',
    locked: [],
    collecting: false,
    results: [],
  };
}

export function emptyPrivate(): HostPrivate {
  return { commits: {}, bets: {}, deadlineAt: null };
}

/**
 * The authoritative game, run on the host's phone. Solo play uses it too,
 * with the host as the only player and no network.
 */
export class HostGame {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private collectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    public s: GameState,
    public priv: HostPrivate,
    private bank: QuestionBank,
    private io: HostIO,
    private now: () => number = Date.now,
  ) {}

  dispose() {
    if (this.timer) clearTimeout(this.timer);
    if (this.collectTimer) clearTimeout(this.collectTimer);
    this.timer = this.collectTimer = null;
  }

  private emit(kind: ChangeKind) {
    this.s.seq++;
    this.io.changed(kind);
  }

  player(pid: string): Player | undefined {
    return this.s.players.find((p) => p.id === pid);
  }

  /** A player joins or comes back. */
  join(pid: string, name: string): 'ok' | 'full' | 'started' {
    const existing = this.player(pid);
    if (existing) {
      const nameChanged = name && existing.name !== name && (this.s.phase === 'lobby' || this.s.phase === 'setup');
      if (!existing.connected || nameChanged) {
        existing.connected = true;
        if (nameChanged) existing.name = name;
        this.emit('lobby');
      }
      return 'ok';
    }
    if (this.s.phase !== 'lobby' && this.s.phase !== 'setup') return 'started';
    if (this.s.players.length >= MAX_PLAYERS) return 'full';
    const used = new Set(this.s.players.map((p) => p.color));
    let color = 0;
    while (used.has(color) && color < PLAYER_COLORS - 1) color++;
    const order = Math.max(...this.s.players.map((p) => p.order)) + 1;
    this.s.players.push({ id: pid, name: name || 'Player', color, order, connected: true, coins: [], score: 0 });
    this.emit('lobby');
    return 'ok';
  }

  setConnected(pid: string, connected: boolean) {
    const p = this.player(pid);
    if (!p || p.connected === connected) return;
    p.connected = connected;
    this.emit('state');
    if (!connected) this.maybeCollect();
  }

  updateSettings(patch: Partial<Settings>) {
    if (this.s.phase !== 'lobby' && this.s.phase !== 'setup') return;
    const next = { ...this.s.settings, ...patch };
    next.categories = [...new Set(next.categories)].slice(0, 5);
    if (![10, 20, 30].includes(next.length)) next.length = 10;
    next.timer = Math.max(0, Math.min(300, Math.round(next.timer)));
    this.s.settings = next;
    this.emit('lobby');
  }

  toSetup() {
    if (this.s.phase !== 'lobby') return;
    this.s.phase = 'setup';
    this.emit('lobby');
  }

  backToLobby() {
    if (this.s.phase !== 'setup' || this.s.mode === 'solo') return;
    this.s.phase = 'lobby';
    this.emit('lobby');
  }

  canStart(): boolean {
    const { categories } = this.s.settings;
    return (this.s.phase === 'setup' || this.s.phase === 'lobby') && categories.length >= 1 && categories.length <= 5;
  }

  /** Draws the questions and starts the first one. Returns the chosen ids. */
  async start(seen: Set<string>): Promise<string[]> {
    if (!this.canStart()) return [];
    const { categories, lang } = this.s.settings;
    await this.bank.ensure(categories, [lang]);
    this.s.gameId = randomId(10);
    const qids = selectQuestions(this.bank, this.s.settings, seen, this.s.gameId);
    if (!qids.length) return [];
    this.s.qids = qids;
    // A short bank could give fewer questions than asked; the coin pool follows the game length.
    const pool = makePool(this.s.settings.length).slice(-qids.length);
    for (const p of this.s.players) {
      p.coins = pool.slice();
      p.score = 0;
    }
    this.s.results = [];
    this.s.index = 0;
    this.beginQuestion('start');
    return qids;
  }

  private beginQuestion(kind: ChangeKind) {
    this.dispose();
    this.s.phase = 'question';
    this.s.tok = randomId(8);
    this.s.locked = [];
    this.s.collecting = false;
    this.priv = emptyPrivate();
    const secs = this.s.settings.timer;
    if (secs > 0) {
      this.priv.deadlineAt = this.now() + secs * 1000;
      this.timer = setTimeout(() => this.timeUp(), secs * 1000);
    }
    this.emit(kind);
  }

  /** Milliseconds left on the current question, or null without a timer. */
  timeLeft(): number | null {
    if (this.s.phase !== 'question' || this.priv.deadlineAt === null || this.s.collecting) return null;
    return Math.max(0, this.priv.deadlineAt - this.now());
  }

  /** A remote player locks in by sending the hash of their bet. */
  commit(pid: string, tok: string, hash: string) {
    if (this.s.phase !== 'question' || this.s.collecting || tok !== this.s.tok) return;
    if (!this.player(pid) || this.s.locked.includes(pid)) return;
    this.priv.commits[pid] = hash;
    this.s.locked.push(pid);
    this.emit('locked');
    this.maybeCollect();
  }

  /** The host's own player locks in; no hash needed on their own phone. */
  lockLocal(pid: string, tok: string, bet: Bet): boolean {
    if (this.s.phase !== 'question' || this.s.collecting || tok !== this.s.tok) return false;
    const p = this.player(pid);
    if (!p || this.s.locked.includes(pid) || !this.validBet(p, bet)) return false;
    this.priv.bets[pid] = bet;
    this.s.locked.push(pid);
    this.emit('locked');
    this.maybeCollect();
    return true;
  }

  private validBet(p: Player, bet: Bet): boolean {
    const q = this.bank.get(this.s.qids[this.s.index]);
    return !!q && p.coins.includes(bet.coin) && isValidAnswer(q, bet.answer);
  }

  private maybeCollect() {
    if (this.s.phase !== 'question' || this.s.collecting) return;
    const waiting = this.s.players.filter((p) => p.connected && !this.s.locked.includes(p.id));
    if (waiting.length === 0) this.collect();
  }

  timeUp() {
    if (this.s.phase === 'question' && !this.s.collecting) this.collect();
  }

  private collect() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.s.collecting = true;
    const pending = Object.keys(this.priv.commits).filter((pid) => !this.priv.bets[pid]);
    if (!pending.length) {
      this.finish();
      return;
    }
    this.emit('state');
    this.io.requestBets(pending, this.s.tok);
    this.collectTimer = setTimeout(() => this.finish(), COLLECT_TIMEOUT_MS);
  }

  /** A player reveals the bet they committed to. */
  async receiveBet(pid: string, tok: string, bet: Bet) {
    if (this.s.phase !== 'question' || tok !== this.s.tok) return;
    const hash = this.priv.commits[pid];
    const p = this.player(pid);
    if (!hash || !p || this.priv.bets[pid]) return;
    const ok = (await commitHash(tok, bet)) === hash && this.validBet(p, bet);
    if (this.s.phase !== 'question' || tok !== this.s.tok) return;
    if (ok) this.priv.bets[pid] = bet;
    else delete this.priv.commits[pid];
    if (this.s.collecting && Object.keys(this.priv.commits).every((id) => this.priv.bets[id])) this.finish();
  }

  private finish() {
    if (this.s.phase !== 'question') return;
    this.dispose();
    const qid = this.s.qids[this.s.index];
    const q = this.bank.get(qid)!;
    const entries: BetEntry[] = this.s.players.map((p) => {
      const bet = this.priv.bets[p.id];
      if (bet && p.coins.includes(bet.coin)) return { pid: p.id, answer: bet.answer, coin: bet.coin, missed: false };
      return { pid: p.id, answer: null, coin: forfeitCoin(p.coins), missed: true };
    });
    const bets = scoreRound(q, entries, { group: this.s.mode === 'group', penalty: this.s.settings.penalty });
    for (const b of bets) {
      const p = this.player(b.pid)!;
      p.coins = spendCoin(p.coins, b.coin) ?? p.coins;
      p.score += b.delta;
    }
    this.s.results.push({ qid, bets });
    this.s.phase = 'reveal';
    this.s.collecting = false;
    this.priv = emptyPrivate();
    this.emit('result');
  }

  next() {
    if (this.s.phase !== 'reveal') return;
    if (this.s.index + 1 < this.s.qids.length) {
      this.s.index++;
      this.beginQuestion('question');
    } else {
      this.s.phase = 'final';
      this.emit('end');
    }
  }

  /** Back to setup with the same players. */
  playAgain() {
    if (this.s.phase !== 'final') return;
    this.dispose();
    this.s.phase = 'setup';
    this.s.qids = [];
    this.s.results = [];
    this.s.index = 0;
    this.s.locked = [];
    for (const p of this.s.players) {
      p.coins = [];
      p.score = 0;
    }
    this.emit('lobby');
  }

  /**
   * Called after this phone takes over as host, or reloads as host.
   * A question in progress is restarted, since bets held by the old host are lost.
   */
  resume(restart: boolean) {
    if (this.s.phase === 'question') {
      if (restart) {
        this.beginQuestion('question');
      } else if (this.s.collecting) {
        this.collectTimer = setTimeout(() => this.finish(), COLLECT_TIMEOUT_MS);
      } else if (this.priv.deadlineAt !== null) {
        this.timer = setTimeout(() => this.timeUp(), Math.max(0, this.priv.deadlineAt - this.now()));
      }
    }
  }
}
