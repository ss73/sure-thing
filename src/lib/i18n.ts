import { derived, writable } from 'svelte/store';
import en from '../locales/en.json';
import sv from '../locales/sv.json';

type Messages = Record<string, string>;
const LOCALES: Record<string, Messages> = { en, sv };
export const UI_LANGUAGES = Object.keys(LOCALES);

export function detectLang(): string {
  for (const l of typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : []) {
    const base = l.toLowerCase().split('-')[0];
    if (base === 'nb' || base === 'nn' || base === 'no' || base === 'da') continue;
    if (LOCALES[base]) return base;
  }
  return 'en';
}

export type Vars = Record<string, string | number>;

/**
 * A small ICU MessageFormat subset: {name}, {n, number}, {n, plural, =0 {…} one {…} other {…}}
 * with # for the number, and {x, select, a {…} other {…}}. Branches can nest.
 */
export function format(msg: string, vars: Vars, lang: string): string {
  let i = 0;
  const nf = new Intl.NumberFormat(lang);
  const pr = new Intl.PluralRules(lang);

  function parse(hash: string | null, stopAtBrace: boolean): string {
    let out = '';
    while (i < msg.length) {
      const ch = msg[i];
      if (ch === '}' && stopAtBrace) return out;
      if (ch === '{') {
        i++;
        out += arg(hash);
        continue;
      }
      if (ch === '#' && hash !== null) {
        out += hash;
        i++;
        continue;
      }
      out += ch;
      i++;
    }
    return out;
  }

  function readUntil(chars: string): string {
    const start = i;
    while (i < msg.length && !chars.includes(msg[i])) i++;
    return msg.slice(start, i).trim();
  }

  function skipBranch() {
    let depth = 0;
    while (i < msg.length) {
      if (msg[i] === '{') depth++;
      else if (msg[i] === '}') {
        depth--;
        if (depth === 0) {
          i++;
          return;
        }
      }
      i++;
    }
  }

  function arg(hash: string | null): string {
    const name = readUntil(',}');
    const value = vars[name];
    if (msg[i] === '}') {
      i++;
      return value === undefined ? `{${name}}` : typeof value === 'number' ? nf.format(value) : value;
    }
    i++; // ,
    const type = readUntil(',}');
    if (msg[i] === '}') {
      i++;
      return typeof value === 'number' ? nf.format(value) : String(value ?? '');
    }
    i++; // ,
    const n = Number(value);
    const wanted =
      type === 'plural' ? [`=${n}`, pr.select(n), 'other'] : [String(value), 'other'];
    let result: string | null = null;
    const branches = new Map<string, number>();
    while (i < msg.length) {
      const key = readUntil('{}');
      if (msg[i] === '}') {
        i++;
        break;
      }
      branches.set(key, i);
      skipBranch();
    }
    const end = i;
    for (const k of wanted) {
      const at = branches.get(k);
      if (at !== undefined) {
        i = at + 1;
        result = parse(type === 'plural' ? nf.format(n) : hash, true);
        break;
      }
    }
    i = end;
    return result ?? '';
  }

  return parse(null, false);
}

export const lang = writable<string>('en');

export function translate(l: string, key: string, vars: Vars = {}): string {
  const msg = LOCALES[l]?.[key] ?? LOCALES.en[key] ?? key;
  return format(msg, vars, l);
}

/** Store of the translate function for the current language: $t('key', {…}). */
export const t = derived(lang, (l) => (key: string, vars?: Vars) => translate(l, key, vars));
