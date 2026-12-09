import type { Answer, BetResult, CoreQuestion, GameState, Player } from './types';

/** One set of $1–$10 per 10 questions, ascending. */
export function makePool(length: number): number[] {
  const sets = Math.max(1, Math.round(length / 10));
  const pool: number[] = [];
  for (let v = 1; v <= 10; v++) for (let k = 0; k < sets; k++) pool.push(v);
  return pool;
}

export function maxScore(length: number): number {
  return makePool(length).reduce((a, b) => a + b, 0);
}

/** Removes one coin of the given value; returns a new array, or null if not held. */
export function spendCoin(coins: readonly number[], coin: number): number[] | null {
  const i = coins.indexOf(coin);
  if (i < 0) return null;
  const next = coins.slice();
  next.splice(i, 1);
  return next;
}

const EPS = 1e-9;

/** Width of a range, measured on the question's own scale. */
export function rangeWidth(q: CoreQuestion, lo: number, hi: number): number {
  if (q.scale === 'log') return lo > 0 && hi > 0 ? Math.log(hi / lo) : Infinity;
  return hi - lo;
}

/** Largest allowed width, on the same scale as rangeWidth. */
export function widthLimit(q: CoreQuestion): number {
  if (q.scale === 'log') return Math.log(q.max_width && q.max_width > 1 ? q.max_width : 2);
  if (q.max_width) return q.max_width;
  return 0.1 * ((q.max ?? 0) - (q.min ?? 0));
}

export function withinWidth(q: CoreQuestion, lo: number, hi: number): boolean {
  return rangeWidth(q, lo, hi) <= widthLimit(q) * (1 + EPS) + EPS;
}

export function hlAnswer(q: CoreQuestion): 'higher' | 'lower' {
  return (q.answer_num ?? 0) > (q.reference_num ?? 0) ? 'higher' : 'lower';
}

export function isValidAnswer(q: CoreQuestion, a: Answer): boolean {
  if (a === null) return true;
  switch (q.type) {
    case 'mc':
      return typeof a === 'number' && Number.isInteger(a) && a >= 0 && a < 4;
    case 'tf':
      return typeof a === 'boolean';
    case 'hl':
      return a === 'higher' || a === 'lower';
    case 'ballpark':
      return (
        Array.isArray(a) &&
        a.length === 2 &&
        Number.isFinite(a[0]) &&
        Number.isFinite(a[1]) &&
        a[0] <= a[1] &&
        (q.scale !== 'log' || a[0] > 0)
      );
  }
}

export function isCorrect(q: CoreQuestion, a: Answer): boolean {
  if (a === null || !isValidAnswer(q, a)) return false;
  switch (q.type) {
    case 'mc':
      return a === q.answer_index;
    case 'tf':
      return a === q.answer_bool;
    case 'hl':
      return a === hlAnswer(q);
    case 'ballpark': {
      const [lo, hi] = a as [number, number];
      const ans = q.answer_num ?? NaN;
      return lo <= ans && ans <= hi && withinWidth(q, lo, hi);
    }
  }
}

export interface BetEntry {
  pid: string;
  answer: Answer;
  coin: number;
  missed: boolean;
}

/** Scores one question for every player. */
export function scoreRound(
  q: CoreQuestion,
  entries: BetEntry[],
  opts: { group: boolean; penalty: boolean },
): BetResult[] {
  const results: BetResult[] = entries.map((e) => {
    const correct = !e.missed && isCorrect(q, e.answer);
    const penalty = !correct && !e.missed && opts.penalty && e.coin >= 8 ? Math.floor(e.coin / 2) : 0;
    return {
      pid: e.pid,
      answer: e.answer,
      coin: e.coin,
      correct,
      bonus: 0,
      penalty,
      delta: correct ? e.coin : penalty ? -penalty : 0,
      missed: e.missed,
    };
  });
  if (q.type === 'ballpark' && opts.group) {
    const widths = results
      .filter((r) => r.correct)
      .map((r) => ({ r, w: rangeWidth(q, ...(r.answer as [number, number])) }));
    if (widths.length) {
      const min = Math.min(...widths.map((x) => x.w));
      for (const { r, w } of widths) {
        if (w <= min + Math.max(EPS, Math.abs(min) * 1e-9)) {
          r.bonus = r.coin;
          r.delta += r.coin;
        }
      }
    }
  }
  return results;
}

export interface RankRow {
  player: Player;
  place: number;
  score: number;
  correct: number;
  /** Coin values on correct answers, highest first. */
  correctCoins: number[];
}

function compareRows(a: RankRow, b: RankRow): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.correct !== b.correct) return b.correct - a.correct;
  const n = Math.max(a.correctCoins.length, b.correctCoins.length);
  for (let i = 0; i < n; i++) {
    const d = (b.correctCoins[i] ?? 0) - (a.correctCoins[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Ranking with the spec's tie-breaks; fully equal players share a place. */
export function ranking(state: GameState): RankRow[] {
  const rows: RankRow[] = state.players.map((p) => {
    const mine = state.results.flatMap((r) => r.bets.filter((b) => b.pid === p.id));
    const correctCoins = mine
      .filter((b) => b.correct)
      .map((b) => b.coin)
      .sort((x, y) => y - x);
    return { player: p, place: 0, score: p.score, correct: correctCoins.length, correctCoins };
  });
  rows.sort((a, b) => compareRows(a, b) || a.player.order - b.player.order);
  rows.forEach((r, i) => {
    r.place = i > 0 && compareRows(rows[i - 1], r) === 0 ? rows[i - 1].place : i + 1;
  });
  return rows;
}

/** The lowest unused coin, placed on "no answer" when a player misses a question. */
export function forfeitCoin(coins: readonly number[]): number {
  return coins.length ? Math.min(...coins) : 0;
}
