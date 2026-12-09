import { describe, expect, it } from 'vitest';
import { isCorrect, makePool, maxScore, ranking, scoreRound, withinWidth } from '../src/lib/engine/rules';
import { coinSense, verdictFor, zoneOf } from '../src/lib/engine/verdict';
import type { CoreQuestion, GameState } from '../src/lib/engine/types';
import { optionOrder } from '../src/lib/engine/select';

const log: CoreQuestion = { id: 'b1', type: 'ballpark', difficulty: 2, answer_num: 6650, unit: 'km', scale: 'log', min: 100, max: 20000 };
const lin: CoreQuestion = { id: 'b2', type: 'ballpark', difficulty: 2, answer_num: 1969, unit: 'year', scale: 'linear', min: 1900, max: 2020 };

describe('coin pool', () => {
  it('has one set of $1–$10 per 10 questions', () => {
    expect(makePool(10)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(makePool(30)).toHaveLength(30);
    expect(maxScore(10)).toBe(55);
    expect(maxScore(20)).toBe(110);
    expect(maxScore(30)).toBe(165);
  });
});

describe('answers', () => {
  it('checks each format', () => {
    expect(isCorrect({ id: 'm', type: 'mc', difficulty: 1, answer_index: 2 }, 2)).toBe(true);
    expect(isCorrect({ id: 'm', type: 'mc', difficulty: 1, answer_index: 2 }, 1)).toBe(false);
    expect(isCorrect({ id: 't', type: 'tf', difficulty: 1, answer_bool: false }, false)).toBe(true);
    const hl: CoreQuestion = { id: 'h', type: 'hl', difficulty: 1, answer_num: 2850, reference_num: 2500, unit: 'km' };
    expect(isCorrect(hl, 'higher')).toBe(true);
    expect(isCorrect(hl, 'lower')).toBe(false);
    expect(isCorrect(hl, null)).toBe(false);
  });

  it('applies the ballpark width rule on the question scale', () => {
    expect(withinWidth(log, 4000, 8000)).toBe(true);
    expect(withinWidth(log, 4000, 8001)).toBe(false);
    expect(withinWidth(log, 100000, 200000)).toBe(true);
    expect(isCorrect(log, [4000, 8000])).toBe(true);
    expect(isCorrect(log, [3000, 8000])).toBe(false); // too wide
    expect(isCorrect(log, [7000, 9000])).toBe(false); // misses
    // linear: 10% of a 120-year span = 12 years
    expect(isCorrect(lin, [1960, 1972])).toBe(true);
    expect(isCorrect(lin, [1960, 1973])).toBe(false);
    expect(isCorrect({ ...lin, max_width: 20 }, [1960, 1980])).toBe(true);
  });
});

describe('scoring', () => {
  it('keeps a right coin and loses a wrong one', () => {
    const q: CoreQuestion = { id: 't', type: 'tf', difficulty: 1, answer_bool: true };
    const r = scoreRound(q, [
      { pid: 'a', answer: true, coin: 7, missed: false },
      { pid: 'b', answer: false, coin: 9, missed: false },
      { pid: 'c', answer: null, coin: 1, missed: true },
    ], { group: true, penalty: false });
    expect(r.map((x) => x.delta)).toEqual([7, 0, 0]);
  });

  it('applies the overconfidence penalty only when switched on', () => {
    const q: CoreQuestion = { id: 't', type: 'tf', difficulty: 1, answer_bool: true };
    const bets = [
      { pid: 'a', answer: false, coin: 9, missed: false },
      { pid: 'b', answer: false, coin: 7, missed: false },
    ];
    expect(scoreRound(q, bets, { group: true, penalty: true }).map((x) => x.delta)).toEqual([-4, 0]);
    expect(scoreRound(q, bets, { group: true, penalty: false }).map((x) => x.delta)).toEqual([0, 0]);
  });

  it('in group games, only the narrowest range holding the answer scores; ties share', () => {
    const bets = [
      { pid: 'a', answer: [5000, 7000] as [number, number], coin: 5, missed: false },
      { pid: 'b', answer: [6000, 7000] as [number, number], coin: 3, missed: false },
      { pid: 'c', answer: [12000, 24000] as [number, number], coin: 9, missed: false },
      { pid: 'd', answer: [6000, 7000] as [number, number], coin: 2, missed: false },
    ];
    const r = scoreRound(log, bets, { group: true, penalty: true });
    expect(r.map((x) => x.delta)).toEqual([0, 3, -4, 2]);
    expect(r.map((x) => x.correct)).toEqual([false, true, false, true]);
    expect(r[0].held).toBe(true); // held the answer, no penalty
  });

  it('allows any width in group games', () => {
    const r = scoreRound(log, [
      { pid: 'a', answer: [100, 20000], coin: 9, missed: false },
      { pid: 'b', answer: [7000, 8000], coin: 4, missed: false },
    ], { group: true, penalty: false });
    expect(r.map((x) => x.delta)).toEqual([9, 0]);
  });

  it('keeps the width rule in solo play', () => {
    const solo = (answer: [number, number]) =>
      scoreRound(log, [{ pid: 'a', answer, coin: 3, missed: false }], { group: false, penalty: false })[0].delta;
    expect(solo([6000, 7000])).toBe(3);
    expect(solo([100, 20000])).toBe(0);
  });
});

describe('ranking', () => {
  it('breaks ties by correct answers, then by the coins on them, then shares', () => {
    const p = (id: string, score: number, order: number) => ({ id, name: id, color: 0, order, connected: true, coins: [], score });
    const b = (pid: string, coin: number, correct: boolean) => ({ pid, coin, correct, answer: null, held: false, penalty: 0, delta: correct ? coin : 0, missed: false });
    const state = {
      players: [p('a', 10, 0), p('b', 10, 1), p('c', 10, 2), p('d', 10, 3)],
      results: [
        { qid: '1', bets: [b('a', 10, true), b('b', 6, true), b('c', 6, true), b('d', 9, true)] },
        { qid: '2', bets: [b('a', 1, false), b('b', 4, true), b('c', 4, true), b('d', 1, true)] },
      ],
    } as unknown as GameState;
    const r = ranking(state);
    expect(r.map((x) => [x.player.id, x.place])).toEqual([['d', 1], ['b', 2], ['c', 2], ['a', 4]]);
  });
});

describe('Dunning–Kruger verdict', () => {
  const bets = (coins: number[], right: number[]) => coins.map((coin, i) => ({ coin, correct: right.includes(i) }));
  it('measures coin sense between the worst and best use of the same coins', () => {
    const coins = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(coinSense(bets(coins, [9, 8, 7]))).toBe(1);
    expect(coinSense(bets(coins, [0, 1, 2]))).toBe(0);
    expect(coinSense(bets(coins, []))).toBe(0.5);
    expect(coinSense(bets(coins, coins.map((_, i) => i)))).toBe(0.5);
  });

  it('places players in zones', () => {
    expect(zoneOf(0.1)).toBe('stupid');
    expect(zoneOf(0.3)).toBe('despair');
    expect(zoneOf(0.5)).toBe('slope');
    expect(zoneOf(0.9)).toBe('plateau');
    const v = verdictFor(bets([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [9, 8, 7, 6, 5, 4, 3, 2]));
    expect(v.A).toBe(0.8);
    expect(v.zone).toBe('plateau');
  });
});

describe('option order', () => {
  it('is the same for every phone and a permutation', () => {
    expect(optionOrder('g1', 'geo-001')).toEqual(optionOrder('g1', 'geo-001'));
    expect([...optionOrder('g1', 'geo-001')].sort()).toEqual([0, 1, 2, 3]);
  });
});
