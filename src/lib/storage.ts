import type { Settings } from './engine/types';
import type { Session, SessionStore } from './net/node';
import { randomId } from './rng';

const KEY = {
  profile: 'st.profile',
  seen: 'st.seen',
  bests: 'st.bests',
  history: 'st.soloHistory',
  session: 'st.session',
  settings: 'st.settings',
  iosHint: 'st.iosHintDone',
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the game still works */
  }
}

export interface Profile {
  id: string;
  name: string;
  lang: string | null;
  sound: boolean;
  haptics: boolean;
}

export function loadProfile(): Profile {
  const p = read<Partial<Profile>>(KEY.profile, {});
  const profile: Profile = { id: p.id || randomId(12), name: p.name ?? '', lang: p.lang ?? null, sound: p.sound ?? true, haptics: p.haptics ?? true };
  if (!p.id) write(KEY.profile, profile);
  return profile;
}

export function saveProfile(p: Profile) {
  write(KEY.profile, p);
}

const SEEN_CAP = 4000;

export function loadSeen(): Set<string> {
  return new Set(read<string[]>(KEY.seen, []));
}

export function markSeen(ids: string[]) {
  const list = read<string[]>(KEY.seen, []).filter((id) => !ids.includes(id));
  list.push(...ids);
  write(KEY.seen, list.slice(-SEEN_CAP));
}

export function loadBests(): Record<string, number> {
  return read(KEY.bests, {});
}

export interface SoloGame {
  gameId: string;
  length: number;
  score: number;
  p: number;
  at: number;
}

export function loadHistory(): SoloGame[] {
  return read(KEY.history, []);
}

/** Records a finished solo game once. Returns the best earlier score for that length. */
export function recordSolo(g: SoloGame): { previousBest: number | null } {
  const history = loadHistory();
  const earlier = history.filter((h) => h.gameId !== g.gameId && h.length === g.length).map((h) => h.score);
  const previousBest = earlier.length ? Math.max(...earlier) : null;
  if (!history.some((h) => h.gameId === g.gameId)) {
    history.push(g);
    write(KEY.history, history.slice(-30));
    const bests = loadBests();
    if (bests[g.length] === undefined || g.score > bests[g.length]) {
      bests[g.length] = g.score;
      write(KEY.bests, bests);
    }
  }
  return { previousBest };
}

export function loadSettings(): Partial<Settings> {
  return read(KEY.settings, {});
}

export function saveSettings(s: Settings) {
  write(KEY.settings, s);
}

export const sessionStore: SessionStore & { load(): Session | null } = {
  save: (s) => write(KEY.session, s),
  clear: () => localStorage.removeItem(KEY.session),
  load: () => {
    const s = read<Session | null>(KEY.session, null);
    return s && s.v === 1 ? s : null;
  },
};

export const iosHint = {
  done: () => read(KEY.iosHint, false),
  dismiss: () => write(KEY.iosHint, true),
};
