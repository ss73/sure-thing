import type { BetResult, GameState } from './types';

export type Zone = 'stupid' | 'despair' | 'slope' | 'plateau';

export interface Verdict {
  /** Accuracy, 0–1. */
  A: number;
  /** Coin sense, 0–1. */
  c: number;
  /** Position on the curve, 0–1. */
  p: number;
  zone: Zone;
  correct: number;
  total: number;
}

export function zoneOf(p: number): Zone {
  if (p < 0.25) return 'stupid';
  if (p < 0.45) return 'despair';
  if (p < 0.75) return 'slope';
  return 'plateau';
}

/** Coin sense: where the player's score sits between the worst and best use of the same coins. */
export function coinSense(bets: Pick<BetResult, 'coin' | 'correct'>[]): number {
  const k = bets.filter((b) => b.correct).length;
  const n = bets.length;
  if (k === 0 || k === n) return 0.5;
  const coins = bets.map((b) => b.coin).sort((a, b) => a - b);
  const sMin = coins.slice(0, k).reduce((a, b) => a + b, 0);
  const sMax = coins.slice(n - k).reduce((a, b) => a + b, 0);
  if (sMax === sMin) return 0.5;
  const s = bets.filter((b) => b.correct).reduce((a, b) => a + b.coin, 0);
  return (s - sMin) / (sMax - sMin);
}

export function verdictFor(bets: Pick<BetResult, 'coin' | 'correct'>[]): Verdict {
  const total = bets.length;
  const correct = bets.filter((b) => b.correct).length;
  const A = total ? correct / total : 0;
  const c = coinSense(bets);
  const p = 0.5 * A + 0.5 * c;
  return { A, c, p, zone: zoneOf(p), correct, total };
}

export function playerVerdict(state: GameState, pid: string): Verdict {
  return verdictFor(state.results.flatMap((r) => r.bets.filter((b) => b.pid === pid)));
}

/** The popular "confidence vs competence" curve, x and y in 0–1. */
export function curveY(x: number): number {
  const peak = 0.9 * Math.exp(-(((x - 0.12) / 0.085) ** 2));
  const rise = 0.75 / (1 + Math.exp(-(x - 0.62) * 10));
  return Math.min(1, 0.06 + peak + rise);
}
