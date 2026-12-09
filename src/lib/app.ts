import { get, writable } from 'svelte/store';
import { defaultSettings } from './engine/host';
import type { Settings } from './engine/types';
import { ask } from './dialog';
import { detectLang, lang, translate } from './i18n';
import { GameNode, type NodeOptions, type Snapshot } from './net/node';
import type { TransportFactory } from './net/protocol';
import { QuestionBank, browserFetch, type Manifest } from './questions';
import { setHaptics } from './haptics';
import { keepAwake, setSound } from './sound';
import * as store from './storage';

export const bank = new QuestionBank(browserFetch);
export const manifest = writable<Manifest | null>(null);
export const profile = writable(store.loadProfile());
export const snap = writable<Snapshot | null>(null);
/** Join link opened but not yet confirmed: [roomId, secret]. */
export const pendingJoin = writable<[string, string] | null>(null);
export const updateReady = writable<null | (() => void)>(null);

let node: GameNode | null = null;
let unsubscribe: (() => void) | null = null;

profile.subscribe((p) => {
  store.saveProfile(p);
  lang.set(p.lang ?? detectLang());
  setSound(p.sound);
  setHaptics(p.haptics);
});

export function uiLang(): string {
  return get(lang);
}

export async function loadManifest() {
  try {
    manifest.set(await bank.init());
  } catch (e) {
    console.error('Could not load questions', e);
  }
}

async function groupTransport(): Promise<TransportFactory> {
  const { loadNetConfig, trysteroTransport } = await import('./net/trystero');
  const cfg = await loadNetConfig();
  return (roomId, secret) => trysteroTransport(cfg, roomId, secret);
}

function options(transport?: TransportFactory): NodeOptions {
  const p = get(profile);
  return {
    me: { id: p.id, name: p.name.trim() || 'Player' },
    bank,
    langs: () => [uiLang()],
    transport,
    store: store.sessionStore,
    onGameStart: (qids) => store.markSeen(qids),
  };
}

function attach(n: GameNode) {
  unsubscribe?.();
  node = n;
  let lastPhase = '';
  unsubscribe = n.subscribe((s) => {
    snap.set(s);
    const phase = s.state?.phase ?? '';
    if (phase !== lastPhase) {
      lastPhase = phase;
      void keepAwake(phase === 'question' || phase === 'reveal' || phase === 'lobby' || phase === 'setup');
    }
  });
}

export function currentNode(): GameNode | null {
  return node;
}

export function startingSettings(solo: boolean): Settings {
  const m = get(manifest);
  const saved = store.loadSettings();
  const langs = m?.languages ?? ['en'];
  const ui = uiLang();
  const cats = (saved.categories ?? []).filter((c) => m?.categories.some((x) => x.id === c));
  const s = defaultSettings(langs.includes(ui) ? ui : langs[0], cats.length ? cats : (m?.categories.slice(0, 3).map((c) => c.id) ?? []), solo);
  if (saved.length) s.length = saved.length;
  if (saved.penalty) s.penalty = saved.penalty;
  if (!solo && saved.timer !== undefined) s.timer = saved.timer;
  return s;
}

export function rememberSettings(s: Settings) {
  store.saveSettings(s);
}

export function playSolo() {
  attach(GameNode.solo(options(), startingSettings(true)));
}

export async function createGame() {
  const tf = await groupTransport();
  attach(GameNode.createGroup(options(tf), startingSettings(false)));
}

export async function joinGame(roomId: string, secret: string) {
  pendingJoin.set(null);
  const tf = await groupTransport();
  attach(GameNode.join(options(tf), roomId, secret));
}

export function leaveGame() {
  node?.leave();
  node = null;
  unsubscribe?.();
  unsubscribe = null;
  snap.set(null);
  void keepAwake(false);
}

/** Asks before leaving a game, in an in-app dialog. Leaves and returns true if confirmed. */
export async function confirmLeave(): Promise<boolean> {
  const s = get(snap);
  if (!s) return false;
  const l = uiLang();
  const group = s.state?.mode === 'group' || (!s.state && !!s.roomId);
  const body = !group
    ? 'game.leaveBodySolo'
    : s.role === 'host' && s.state && s.state.players.length > 1
      ? 'game.leaveBodyHost'
      : 'game.leaveBody';
  const ok = await ask({
    title: translate(l, 'game.leaveTitle'),
    body: translate(l, body),
    confirm: translate(l, 'game.leaveYes'),
    cancel: translate(l, 'game.stay'),
    danger: true,
  });
  if (ok) leaveGame();
  return ok;
}

/** Sessions this recent are resumed automatically after a reload. */
const RESUME_MS = 30 * 60_000;

export async function resumeSession(): Promise<boolean> {
  const s = store.sessionStore.load();
  if (!s || Date.now() - s.savedAt > RESUME_MS || s.state?.phase === 'final' || (!s.state && !s.roomId)) {
    store.sessionStore.clear();
    return false;
  }
  if (s.me.id !== get(profile).id) return false;
  const tf = s.roomId ? await groupTransport() : undefined;
  attach(GameNode.resume(options(tf), s));
  return true;
}

/** Reads a join link (#j=<roomId>.<secret>) and removes it from the address bar. */
export function parseJoinHash(hash: string): [string, string] | null {
  const m = /[#&]j=([a-z0-9]+)\.([a-z0-9]+)/i.exec(hash);
  return m ? [m[1], m[2]] : null;
}

export function joinUrl(roomId: string, secret: string): string {
  const u = new URL(document.baseURI);
  u.hash = `j=${roomId}.${secret}`;
  return u.toString();
}

/** When the phone wakes up, check the connection and rebuild it if the host doesn't answer. */
export function watchVisibility() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !node) return;
    const n = node;
    const asked = Date.now();
    n.sync();
    setTimeout(() => {
      if (node !== n || n.role !== 'player' || n.status === 'closed') return;
      // No answer to the sync: the data channel probably died while the phone slept.
      if (n.lastHeardFromHost < asked) n.reconnect();
    }, 6000);
  });
}
