import type { Bet, ChangeKind } from '../engine/host';
import type { GameState } from '../engine/types';

export const PROTOCOL = 1;

/** Messages from a player to the host. */
export type PlayerMsg =
  | { t: 'join'; pid: string; name: string; ver: number }
  | { t: 'commit'; pid: string; tok: string; hash: string }
  | { t: 'bet'; pid: string; tok: string; bet: Bet }
  | { t: 'sync'; pid: string }
  | { t: 'ping'; pid: string };

/**
 * Messages from the host. Every state change carries the full public state,
 * tagged with what changed (`kind`: lobby, start, question, locked, result, end, state).
 * The state is small, so a player who misses a message is corrected by the next one.
 */
export type HostMsg =
  | { t: 'state'; kind: ChangeKind; epoch: number; seq: number; state: GameState; timeLeft: number | null }
  | { t: 'reveal-request'; tok: string }
  | { t: 'reject'; reason: 'full' | 'started' | 'version' }
  | { t: 'pong'; seq: number; epoch: number };

export type Msg = PlayerMsg | HostMsg;

/** Peer-to-peer transport for one room. Peers are transport-level ids, not player ids. */
export interface Transport {
  send(msg: Msg, to?: string): void;
  onMessage(cb: (msg: Msg, from: string) => void): void;
  onPeerJoin(cb: (peer: string) => void): void;
  onPeerLeave(cb: (peer: string) => void): void;
  onError?(cb: (err: string) => void): void;
  peerCount(): number;
  close(): void;
}

export type TransportFactory = (roomId: string, secret: string) => Transport;
