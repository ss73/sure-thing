export type QType = 'mc' | 'tf' | 'hl' | 'ballpark';

/** Language-neutral record, as exported to questions/core/<category>.json. */
export interface CoreQuestion {
  id: string;
  type: QType;
  difficulty: 1 | 2 | 3;
  answer_index?: number;
  answer_bool?: boolean;
  answer_num?: number;
  reference_num?: number;
  unit?: string;
  scale?: 'linear' | 'log';
  min?: number;
  max?: number;
  max_width?: number;
}

export interface QuestionText {
  text: string;
  options?: string[];
  explanation?: string;
}

export interface Question extends CoreQuestion {
  category: string;
}

/**
 * A player's answer.
 * mc: option index in the original (unshuffled) order. tf: boolean.
 * hl: 'higher' | 'lower'. ballpark: [low, high]. null: no answer.
 */
export type Answer = number | boolean | 'higher' | 'lower' | [number, number] | null;

export type Phase = 'lobby' | 'setup' | 'question' | 'reveal' | 'final';
export type GameLength = 10 | 20 | 30;

export interface Settings {
  categories: string[];
  length: GameLength;
  /** Question language chosen by the host. */
  lang: string;
  /** Seconds per question, 0 = off. */
  timer: number;
  /** Optional variant: a wrong coin of $8+ subtracts half its value. */
  penalty: boolean;
}

export interface Player {
  id: string;
  name: string;
  color: number;
  /** Join order; the earliest connected player takes over if the host is lost. */
  order: number;
  connected: boolean;
  /** Unused coins, ascending. */
  coins: number[];
  score: number;
}

export interface BetResult {
  pid: string;
  answer: Answer;
  coin: number;
  correct: boolean;
  /** Group ballpark: the range held the answer, but a narrower one won. Scores nothing, no penalty. */
  held: boolean;
  /** Overconfidence penalty (positive number, subtracted). */
  penalty: number;
  /** Total change in score this round. */
  delta: number;
  /** True when the player did not lock in (or their bet could not be verified). */
  missed: boolean;
}

export interface RoundResult {
  qid: string;
  bets: BetResult[];
}

export interface GameState {
  v: 1;
  mode: 'solo' | 'group';
  /** Unique per game, also used for the MC shuffle seed. */
  gameId: string;
  /** Incremented when another phone takes over as host. */
  epoch: number;
  seq: number;
  hostId: string;
  phase: Phase;
  settings: Settings;
  players: Player[];
  qids: string[];
  index: number;
  /** Token for the current question round; changes when a question is (re)started. */
  tok: string;
  locked: string[];
  /** Host has asked players for their bets. */
  collecting: boolean;
  results: RoundResult[];
}

export const PLAYER_COLORS = 8;
export const MAX_PLAYERS = 8;
