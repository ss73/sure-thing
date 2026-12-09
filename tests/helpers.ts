import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QuestionBank } from '../src/lib/questions';
import type { Msg, Transport } from '../src/lib/net/protocol';

const QDIR = join(__dirname, '..', 'public');

export function testBank(): QuestionBank {
  return new QuestionBank(async (path) => JSON.parse(readFileSync(join(QDIR, path), 'utf8')));
}

/** An in-memory room that behaves like a mesh of data channels. */
export class Bus {
  private members = new Map<string, MemTransport>();
  private n = 0;
  /** Messages are delivered asynchronously, like a network. */
  private queue: (() => void)[] = [];
  /** How to let other async work run; replaced in fake-timer tests. */
  wait: () => Promise<unknown> = () => new Promise((r) => setTimeout(r, 0));

  transport = (): Transport => {
    const t = new MemTransport(this, `peer${++this.n}`);
    for (const other of this.members.values()) {
      this.defer(() => other.fireJoin(t.id));
      this.defer(() => t.fireJoin(other.id));
    }
    this.members.set(t.id, t);
    return t;
  };

  defer(fn: () => void) {
    this.queue.push(fn);
  }

  /** Runs queued deliveries (and anything they queue) until quiet. */
  async flush(rounds = 50) {
    for (let i = 0; i < rounds; i++) {
      // Let promise chains (hashing) settle between rounds.
      await this.wait();
      const q = this.queue.splice(0);
      if (!q.length && i > 2) {
        await this.wait();
        if (!this.queue.length) return;
      }
      for (const fn of q) fn();
    }
  }

  deliver(from: string, msg: Msg, to?: string) {
    const copy = structuredClone(msg);
    for (const m of this.members.values()) {
      if (m.id === from || (to && m.id !== to)) continue;
      this.defer(() => m.fireMsg(copy, from));
    }
  }

  drop(id: string) {
    const t = this.members.get(id);
    if (!t) return;
    this.members.delete(id);
    t.dead = true;
    for (const other of this.members.values()) this.defer(() => other.fireLeave(id));
  }
}

export class MemTransport implements Transport {
  dead = false;
  private msgCbs: ((m: Msg, from: string) => void)[] = [];
  private joinCbs: ((p: string) => void)[] = [];
  private leaveCbs: ((p: string) => void)[] = [];
  constructor(private bus: Bus, public id: string) {}
  send(msg: Msg, to?: string) {
    if (!this.dead) this.bus.deliver(this.id, msg, to);
  }
  onMessage(cb: (m: Msg, from: string) => void) {
    this.msgCbs.push(cb);
  }
  onPeerJoin(cb: (p: string) => void) {
    this.joinCbs.push(cb);
  }
  onPeerLeave(cb: (p: string) => void) {
    this.leaveCbs.push(cb);
  }
  peerCount() {
    return 0;
  }
  close() {
    this.bus.drop(this.id);
  }
  fireMsg(m: Msg, from: string) {
    if (!this.dead) for (const cb of this.msgCbs) cb(m, from);
  }
  fireJoin(p: string) {
    if (!this.dead) for (const cb of this.joinCbs) cb(p);
  }
  fireLeave(p: string) {
    if (!this.dead) for (const cb of this.leaveCbs) cb(p);
  }
}
