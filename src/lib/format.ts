import type { Answer, Question, QuestionText } from './engine/types';
import { translate } from './i18n';

const INTL_UNITS: Record<string, string> = {
  km: 'kilometer',
  m: 'meter',
  cm: 'centimeter',
  kg: 'kilogram',
  celsius: 'celsius',
  percent: 'percent',
  kmh: 'kilometer-per-hour',
  ms: 'meter-per-second',
};

/** Units counted in whole numbers. */
const WHOLE = new Set(['year', 'count', 'people']);

function digits(n: number): number {
  const a = Math.abs(n);
  if (a === 0 || a >= 1000) return 0;
  if (a >= 100) return 1;
  if (a >= 1) return 2;
  return 3;
}

export function formatNumber(n: number, lang: string, unit?: string): string {
  if (unit === 'year') return String(Math.round(n));
  return new Intl.NumberFormat(lang, { maximumFractionDigits: WHOLE.has(unit ?? '') ? 0 : digits(n) }).format(n);
}

/** A number with its unit, formatted for a language: "6,650 km", "6 650 km", "1969". */
export function formatValue(n: number, unit: string | undefined, lang: string): string {
  const max = WHOLE.has(unit ?? '') ? 0 : digits(n);
  if (unit && INTL_UNITS[unit]) {
    try {
      return new Intl.NumberFormat(lang, { style: 'unit', unit: INTL_UNITS[unit], unitDisplay: 'short', maximumFractionDigits: max }).format(n);
    } catch {
      /* fall through */
    }
  }
  if (unit === 'usd') {
    return new Intl.NumberFormat(lang, { style: 'currency', currency: 'USD', maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 2 }).format(n);
  }
  const num = formatNumber(n, lang, unit);
  switch (unit) {
    case 'year':
    case 'count':
    case undefined:
      return num;
    default:
      return translate(lang, `unit.${unit}`, { n: num, count: n });
  }
}

export function formatRange(lo: number, hi: number, unit: string | undefined, lang: string): string {
  return translate(lang, 'range', { low: formatValue(lo, unit, lang), high: formatValue(hi, unit, lang) });
}

/** Short text for a player's answer. */
export function answerLabel(q: Question, text: QuestionText | undefined, a: Answer, lang: string): string {
  if (a === null) return translate(lang, 'reveal.noAnswer');
  switch (q.type) {
    case 'mc':
      return text?.options?.[a as number] ?? '?';
    case 'tf':
      return translate(lang, a ? 'q.true' : 'q.false');
    case 'hl':
      return translate(lang, a === 'higher' ? 'q.higher' : 'q.lower');
    case 'ballpark': {
      const [lo, hi] = a as [number, number];
      return formatRange(lo, hi, q.unit, lang);
    }
  }
}

/** The right answer, written out. */
export function correctLabel(q: Question, text: QuestionText | undefined, lang: string): string {
  switch (q.type) {
    case 'mc':
      return text?.options?.[q.answer_index!] ?? '?';
    case 'tf':
      return translate(lang, q.answer_bool ? 'q.true' : 'q.false');
    case 'hl':
      return translate(lang, 'reveal.hlAnswer', {
        dir: translate(lang, q.answer_num! > q.reference_num! ? 'q.higher' : 'q.lower'),
        value: formatValue(q.answer_num!, q.unit, lang),
      });
    case 'ballpark':
      return formatValue(q.answer_num!, q.unit, lang);
  }
}

// ---------- ballpark slider maths ----------

export function toValue(q: Question, t: number): number {
  const min = q.min!;
  const max = q.max!;
  const v = q.scale === 'log' ? min * Math.pow(max / min, t) : min + t * (max - min);
  return roundNice(q, v);
}

export function toPos(q: Question, v: number): number {
  const min = q.min!;
  const max = q.max!;
  const t = q.scale === 'log' ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min);
  return Math.max(0, Math.min(1, t));
}

/** Slider step near a value: three significant digits on a log scale, 1/400 of the span on a linear one. */
export function stepFor(q: Question, v: number): number {
  const whole = WHOLE.has(q.unit ?? '') || q.unit === 'years' || q.unit === 'days';
  let step: number;
  if (q.scale === 'log') step = Math.pow(10, Math.floor(Math.log10(Math.abs(v) || 1)) - 2);
  else step = Math.pow(10, Math.floor(Math.log10((q.max! - q.min!) / 400 || 1)));
  return whole ? Math.max(1, step) : step;
}

const clean = (n: number) => Number(n.toPrecision(12));

/** Rounds a slider value to a sensible precision for the question. */
export function roundNice(q: Question, v: number): number {
  const step = stepFor(q, v);
  return clean(Math.round(v / step) * step);
}

/** Width limit in display terms: a ratio on log scales, an absolute width on linear ones. */
export function displayLimit(q: Question): number {
  if (q.scale === 'log') return q.max_width && q.max_width > 1 ? q.max_width : 2;
  return q.max_width ?? 0.1 * (q.max! - q.min!);
}

/** Parses a typed number, accepting spaces and the language's decimal separator. */
export function parseNumber(s: string, lang: string): number {
  let t = s.replace(/[\s\u00a0\u202f]/g, '');
  const dec = new Intl.NumberFormat(lang).format(1.5).charAt(1);
  if (dec === ',') t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/,/g, '');
  return t === '' ? NaN : Number(t);
}

// ---------- ballpark guess and spread ----------

const LOG_FACTORS = [1.1, 1.25, 1.5, 2, 3, 5, 10];

function wholeUnit(q: Question): boolean {
  return WHOLE.has(q.unit ?? '') || q.unit === 'years' || q.unit === 'days';
}

/**
 * Spread choices for a ballpark question: how far either side of the guess the range reaches.
 * Linear scale: half-widths in 1-2-5 steps (0 means an exact guess, for whole-number units).
 * Log scale: factors, so the range runs from guess ÷ f to guess × f.
 * In solo play only spreads within the width limit are offered, the widest allowed one included.
 */
export function spreadOptions(q: Question, solo: boolean): number[] {
  if (q.scale === 'log') {
    if (!solo) return LOG_FACTORS;
    const maxF = Math.sqrt(displayLimit(q));
    const out = LOG_FACTORS.filter((f) => f <= maxF + 1e-9);
    const top = Math.floor(maxF * 100) / 100;
    if (!out.length || out[out.length - 1] < maxF / 1.1) out.push(top);
    return out;
  }
  const span = q.max! - q.min!;
  const whole = wholeUnit(q);
  const from = Math.max(span / 250, whole ? 1 : 0);
  const out: number[] = whole ? [0] : [];
  for (let e = Math.floor(Math.log10(from || 1)); out.length < 12; e++) {
    for (const m of [1, 2, 5]) {
      const v = clean(m * Math.pow(10, e));
      if (v >= from - 1e-9 && v <= span / 4 + 1e-9) out.push(v);
    }
    if (Math.pow(10, e) > span) break;
  }
  if (!solo) return out;
  const half = displayLimit(q) / 2;
  const allowed = out.filter((v) => v <= half + 1e-9);
  const last = allowed[allowed.length - 1] ?? 0;
  if (last < half / 1.2) {
    // Rounded down, so the widest chip stays within the limit.
    const unit = whole ? 1 : Math.pow(10, Math.floor(Math.log10(half)) - 1);
    const top = clean(Math.floor(half / unit) * unit);
    if (top > last) allowed.push(top);
  }
  return allowed;
}

/** The range for a guess and a spread, kept inside the question's limits. */
export function rangeFor(q: Question, guess: number, spread: number): [number, number] {
  const lo = q.scale === 'log' ? guess / spread : guess - spread;
  const hi = q.scale === 'log' ? guess * spread : guess + spread;
  const nice = (v: number) => (q.scale === 'log' ? Number(v.toPrecision(3)) : clean(v));
  return [Math.max(q.min!, nice(lo)), Math.min(q.max!, nice(hi))];
}

/** Step for the − and + buttons next to the guess. */
export function guessStep(q: Question, guess: number): number {
  if (q.scale === 'log') return Math.pow(10, Math.floor(Math.log10(Math.abs(guess) || 1)) - 1);
  return stepFor(q, guess);
}
