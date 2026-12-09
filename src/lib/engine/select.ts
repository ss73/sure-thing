import type { QuestionBank } from '../questions';
import { seeded, shuffle } from '../rng';
import type { Question, Settings } from './types';

const DIFFICULTY_MIX: Record<1 | 2 | 3, number> = { 1: 0.35, 2: 0.45, 3: 0.2 };

/** Picks `count` questions from a category: unseen first, balanced across difficulty. */
function pickFromCategory(pool: Question[], count: number, seen: Set<string>, rnd: () => number): Question[] {
  const unseen = shuffle(pool.filter((q) => !seen.has(q.id)), rnd);
  const seenQs = shuffle(pool.filter((q) => seen.has(q.id)), rnd);
  const picked: Question[] = [];
  const take = (q: Question) => {
    picked.push(q);
    const i = unseen.indexOf(q);
    if (i >= 0) unseen.splice(i, 1);
  };
  for (const d of [1, 2, 3] as const) {
    const want = Math.round(count * DIFFICULTY_MIX[d]);
    for (const q of unseen.filter((x) => x.difficulty === d).slice(0, want)) {
      if (picked.length < count) take(q);
    }
  }
  while (picked.length < count && unseen.length) take(unseen[0]);
  while (picked.length < count && seenQs.length) picked.push(seenQs.shift()!);
  return picked;
}

/** Orders questions so the same category rarely comes twice in a row. */
function spreadCategories(qs: Question[], rnd: () => number): Question[] {
  const rest = shuffle(qs, rnd);
  const out: Question[] = [];
  while (rest.length) {
    const prev = out[out.length - 1]?.category;
    // Prefer the category with most remaining questions that differs from the previous one.
    const counts = new Map<string, number>();
    for (const q of rest) counts.set(q.category, (counts.get(q.category) ?? 0) + 1);
    let best = -1;
    let bestCount = -1;
    rest.forEach((q, i) => {
      const c = counts.get(q.category)!;
      if (q.category !== prev && c > bestCount) {
        best = i;
        bestCount = c;
      }
    });
    out.push(rest.splice(best < 0 ? 0 : best, 1)[0]);
  }
  return out;
}

/**
 * Draws a game's questions evenly across the chosen categories, in the game language.
 * The bank must already have the categories and language loaded.
 */
export function selectQuestions(bank: QuestionBank, settings: Settings, seen: Set<string>, seed: string): string[] {
  const rnd = seeded(seed);
  const cats = shuffle(settings.categories, rnd);
  const pools = new Map(
    cats.map((c) => [c, bank.idsFor(c, settings.lang).map((id) => bank.get(id)!).filter(Boolean)]),
  );
  const usable = cats.filter((c) => pools.get(c)!.length > 0);
  if (!usable.length) return [];
  const want = new Map(usable.map((c) => [c, Math.floor(settings.length / usable.length)]));
  for (let i = 0; i < settings.length % usable.length; i++) want.set(usable[i], want.get(usable[i])! + 1);

  const picked: Question[] = [];
  let shortfall = 0;
  for (const c of usable) {
    const got = pickFromCategory(pools.get(c)!, want.get(c)!, seen, rnd);
    shortfall += want.get(c)! - got.length;
    picked.push(...got);
  }
  // A category with too few questions: top up from the others.
  for (const c of usable) {
    if (shortfall <= 0) break;
    const ids = new Set(picked.map((q) => q.id));
    const extra = pickFromCategory(pools.get(c)!.filter((q) => !ids.has(q.id)), shortfall, seen, rnd);
    picked.push(...extra);
    shortfall -= extra.length;
  }
  return spreadCategories(picked, rnd).map((q) => q.id);
}

/** MC option order for a question, shuffled once per game and identical on every phone. */
export function optionOrder(gameId: string, qid: string): number[] {
  return shuffle([0, 1, 2, 3], seeded(`${gameId}:${qid}`));
}
