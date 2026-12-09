import { joinRoom } from 'trystero';
import type { Msg, Transport } from './protocol';

/** Loaded from public/config.json, so relays can be swapped without a code change. */
export interface NetConfig {
  appId: string;
  relayUrls: string[];
  relayRedundancy: number;
  iceServers: RTCIceServer[];
  turn: { urls: string | string[]; username?: string; credential?: string }[];
}

let configPromise: Promise<NetConfig> | null = null;

export function loadNetConfig(): Promise<NetConfig> {
  configPromise ??= fetch(new URL('config.json', document.baseURI))
    .then((r) => r.json() as Promise<NetConfig>)
    .catch(() => ({ appId: 'sure-thing', relayUrls: [], relayRedundancy: 4, iceServers: [], turn: [] }));
  return configPromise;
}

/** One game room over WebRTC, with the handshake encrypted by the room secret. */
export function trysteroTransport(cfg: NetConfig, roomId: string, secret: string): Transport {
  const room = joinRoom(
    {
      appId: cfg.appId,
      password: secret,
      identity: 'none',
      relayConfig: {
        ...(cfg.relayUrls.length ? { urls: cfg.relayUrls } : {}),
        redundancy: cfg.relayRedundancy,
      },
      ...(cfg.iceServers.length ? { rtcConfig: { iceServers: cfg.iceServers } } : {}),
      ...(cfg.turn.length ? { turnConfig: cfg.turn } : {}),
    },
    roomId,
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const action = room.makeAction<any>('m');
  const errorCbs: ((e: string) => void)[] = [];
  room.onError((e) => errorCbs.forEach((cb) => cb(String((e as { code?: string }).code ?? e))));
  return {
    send(msg: Msg, to?: string) {
      action.send(msg, to ? { target: to } : undefined).catch(() => {});
    },
    onMessage(cb) {
      action.onMessage((data: unknown, ctx) => cb(data as Msg, ctx.peerId));
    },
    onPeerJoin(cb) {
      room.onPeerJoin(({ peerId }) => cb(peerId));
    },
    onPeerLeave(cb) {
      room.onPeerLeave(({ peerId }) => cb(peerId));
    },
    onError(cb) {
      errorCbs.push(cb);
    },
    peerCount: () => Object.keys(room.getPeers()).length,
    close() {
      room.leave().catch(() => {});
    },
  };
}
