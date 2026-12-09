import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '../src/lib/engine/host';
import { isCorrect, maxScore } from '../src/lib/engine/rules';
import type { Answer, Question } from '../src/lib/engine/types';
import { GameNode, HANDOVER_MS, type NodeOptions } from '../src/lib/net/node';
import type { QuestionBank } from '../src/lib/questions';
import { Bus, testBank } from './helpers';

let bank: QuestionBank;
beforeAll(async () => {
  bank = testBank();
  await bank.init();
});

const opts = (bus: Bus | null, id: string, extra: Partial<NodeOptions> = {}): NodeOptions => ({
  me: { id, name: id.toUpperCase() },
  bank,
  langs: () => ['en'],
  transport: bus?.transport,
  ...extra,
});

/** The right answer for a question, in the shape the UI sends. */
function rightAnswer(q: Question): Answer {
  switch (q.type) {
    case 'mc':
      return q.answer_index!;
    case 'tf':
      return q.answer_bool!;
    case 'hl':
      return q.answer_num! > q.reference_num! ? 'higher' : 'lower';
    case 'ballpark': {
      const a = q.answer_num!;
      if (q.scale === 'log') return [a / 1.2, a * 1.2];
      const w = q.max_width ?? 0.1 * (q.max! - q.min!);
      return [a - w / 4, a + w / 4];
    }
  }
}

function wrongAnswer(q: Question): Answer {
  switch (q.type) {
    case 'mc':
      return (q.answer_index! + 1) % 4;
    case 'tf':
      return !q.answer_bool;
    case 'hl':
      return q.answer_num! > q.reference_num! ? 'lower' : 'higher';
    case 'ballpark':
      return [q.min!, q.min!];
  }
}

afterEach(() => {
  vi.useRealTimers();
});

describe('solo game', () => {
  it('plays 10 questions to the maximum score when every answer is right', async () => {
    const n = GameNode.solo(opts(null, 'solo'), { ...defaultSettings('en', ['geography', 'science'], true) });
    expect(n.state!.phase).toBe('setup');
    expect(await n.start(new Set())).toBe(true);
    for (let i = 0; i < 10; i++) {
      const s = n.state!;
      expect(s.phase).toBe('question');
      const q = bank.get(s.qids[s.index])!;
      const coin = Math.max(...s.players[0].coins);
      expect(await n.lockIn(rightAnswer(q), coin)).toBe(true);
      expect(n.state!.phase).toBe('reveal');
      expect(isCorrect(q, rightAnswer(q))).toBe(true);
      n.next();
    }
    expect(n.state!.phase).toBe('final');
    expect(n.state!.players[0].score).toBe(maxScore(10));
    expect(n.state!.players[0].coins).toEqual([]);
    const cats = new Set(n.state!.qids.map((id) => bank.get(id)!.category));
    expect(cats).toEqual(new Set(['geography', 'science']));
  });

  it('avoids questions already seen', async () => {
    const n = GameNode.solo(opts(null, 'solo'), defaultSettings('en', ['food'], true));
    await n.start(new Set());
    const first = new Set(n.state!.qids);
    const m = GameNode.solo(opts(null, 'solo'), defaultSettings('en', ['food'], true));
    await m.start(first);
    expect(m.state!.qids.filter((id) => first.has(id))).toEqual([]);
  });
});

async function groupOf(bus: Bus, ids: string[]) {
  const host = GameNode.createGroup(opts(bus, ids[0]), defaultSettings('en', ['history', 'sports'], false));
  const players = ids.slice(1).map((id) => GameNode.join(opts(bus, id), host.roomId, host.secret));
  await bus.flush();
  return { host, players, all: [host, ...players] };
}

describe('group game', () => {
  it('joins players, hides bets until reveal, scores and ranks', async () => {
    const bus = new Bus();
    const { host, players, all } = await groupOf(bus, ['h', 'p1', 'p2']);
    expect(host.state!.players.map((p) => p.id)).toEqual(['h', 'p1', 'p2']);
    for (const p of players) expect(p.state!.players).toHaveLength(3);

    host.updateSettings({ length: 10, timer: 0 });
    host.toSetup();
    await bus.flush();
    expect(players[0].state!.phase).toBe('setup');
    await host.start(new Set());
    await bus.flush();

    for (let i = 0; i < 10; i++) {
      const s = host.state!;
      expect(s.phase).toBe('question');
      for (const p of players) expect(p.state!.tok).toBe(s.tok);
      const q = bank.get(s.qids[s.index])!;
      // h always right with the highest coin; p1 always wrong; p2 right with the lowest coin.
      await players[0].lockIn(wrongAnswer(q), Math.max(...players[0].state!.players[1].coins));
      await bus.flush();
      expect(host.state!.locked).toEqual(['p1']);
      // The host has only the hash: no bet is visible before the reveal.
      expect(JSON.stringify(players[1].state)).not.toContain('salt');
      await players[1].lockIn(rightAnswer(q), Math.min(...players[1].state!.players[2].coins));
      await host.lockIn(rightAnswer(q), Math.max(...host.state!.players[0].coins));
      await bus.flush();
      for (const n of all) expect(n.state!.phase).toBe('reveal');
      const r = host.state!.results[i];
      expect(r.bets.find((b) => b.pid === 'p1')!.correct).toBe(false);
      expect(r.bets.find((b) => b.pid === 'p2')!.correct).toBe(true);
      expect(r.bets.every((b) => !b.missed)).toBe(true);
      host.next();
      await bus.flush();
    }
    for (const n of all) expect(n.state!.phase).toBe('final');
    const score = (id: string) => host.state!.players.find((p) => p.id === id)!.score;
    // Ballpark ties for narrowest range can add bonuses; at least the base must hold.
    expect(score('h')).toBeGreaterThanOrEqual(55);
    expect(score('p1')).toBe(0);
    expect(score('p2')).toBeGreaterThanOrEqual(55);
    expect(players[0].state).toEqual(host.state);
  });

  it('rejects a bet that does not match its commitment', async () => {
    const bus = new Bus();
    const { host, players } = await groupOf(bus, ['h', 'p1']);
    host.updateSettings({ timer: 0 });
    await host.start(new Set());
    await bus.flush();
    const q = bank.get(host.state!.qids[0])!;
    await players[0].lockIn(rightAnswer(q), 10);
    await bus.flush();
    // Change the bet after committing: the host must not accept it.
    players[0].myBet = { ...players[0].myBet!, coin: 9 };
    await host.lockIn(rightAnswer(q), 1);
    await bus.flush(200);
    await new Promise((r) => setTimeout(r, 5200));
    await bus.flush();
    const bet = host.state!.results[0].bets.find((b) => b.pid === 'p1')!;
    expect(bet.missed).toBe(true);
    expect(bet.coin).toBe(1); // lowest coin forfeited
  }, 10_000);

  it('puts the lowest coin on "no answer" when the timer runs out', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    const bus = new Bus();
    bus.wait = () => vi.advanceTimersByTimeAsync(1);
    const flush = () => bus.flush();
    const { host, players } = await groupOf(bus, ['h', 'p1']);
    host.updateSettings({ timer: 30 });
    await host.start(new Set());
    await flush();
    expect(players[0].deadline).not.toBeNull();
    const q = bank.get(host.state!.qids[0])!;
    await host.lockIn(rightAnswer(q), 5);
    await vi.advanceTimersByTimeAsync(31_000);
    const bet = host.state!.results[0].bets.find((b) => b.pid === 'p1')!;
    expect(bet).toMatchObject({ missed: true, coin: 1, correct: false });
    expect(host.state!.players.find((p) => p.id === 'p1')!.coins).not.toContain(1);
  });

  it('keeps coins and score when a player drops and rejoins', async () => {
    const bus = new Bus();
    const { host, players } = await groupOf(bus, ['h', 'p1']);
    host.updateSettings({ timer: 0 });
    await host.start(new Set());
    await bus.flush();
    const q = bank.get(host.state!.qids[0])!;
    await players[0].lockIn(rightAnswer(q), 10);
    await host.lockIn(rightAnswer(q), 10);
    await bus.flush();
    host.next();
    await bus.flush();
    const saved = players[0].state!;
    players[0].leave();
    await bus.flush();
    expect(host.state!.players.find((p) => p.id === 'p1')!.connected).toBe(false);
    const back = GameNode.resume(opts(bus, 'p1'), {
      v: 1, roomId: host.roomId, secret: host.secret, me: { id: 'p1', name: 'P1' }, role: 'player',
      state: saved, priv: null, myBet: null, savedAt: Date.now(),
    });
    await bus.flush();
    const p1 = host.state!.players.find((p) => p.id === 'p1')!;
    expect(p1.connected).toBe(true);
    expect(p1.score).toBeGreaterThanOrEqual(10);
    expect(p1.coins).not.toContain(10);
    expect(back.state!.index).toBe(1);
  });

  it('hands over to the earliest player when the host is gone for 60 s', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    const bus = new Bus();
    bus.wait = () => vi.advanceTimersByTimeAsync(1);
    const flush = () => bus.flush();
    const { host, players } = await groupOf(bus, ['h', 'p1', 'p2']);
    host.updateSettings({ timer: 0 });
    await host.start(new Set());
    await flush();
    const q = bank.get(host.state!.qids[0])!;
    for (const n of [host, ...players]) await n.lockIn(rightAnswer(q), 3);
    await flush();
    host.next();
    await flush();
    const scores = host.state!.players.map((p) => p.score);
    // Host phone disappears mid-question.
    (host as unknown as { t: { close(): void } }).t.close();
    host.leave();
    await flush();
    expect(players[0].hostLostAt).not.toBeNull();
    await vi.advanceTimersByTimeAsync(HANDOVER_MS + 2000);
    await flush();
    expect(players[0].role).toBe('host');
    expect(players[1].role).toBe('player');
    const s = players[1].state!;
    expect(s.hostId).toBe('p1');
    expect(s.epoch).toBe(1);
    expect(s.index).toBe(1);
    expect(s.phase).toBe('question');
    expect(s.players.map((p) => p.score)).toEqual(scores);
    // Play continues under the new host.
    const q2 = bank.get(s.qids[1])!;
    await players[1].lockIn(rightAnswer(q2), 4);
    await players[0].lockIn(rightAnswer(q2), 4);
    await flush();
    expect(players[1].state!.phase).toBe('reveal');
    expect(players[1].state!.results).toHaveLength(2);
  });
});
