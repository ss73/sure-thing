import type { CoreQuestion, Question, QuestionText } from './engine/types';

export interface CategoryInfo {
  id: string;
  name: Record<string, string>;
  questions: number;
  byLanguage: Record<string, number>;
}

export interface Manifest {
  version: string;
  languages: string[];
  categories: CategoryInfo[];
}

export type FetchJson = (path: string) => Promise<unknown>;

/** Loads the exported question bundles on demand and keeps them in memory. */
export class QuestionBank {
  manifest!: Manifest;
  private core = new Map<string, Question>();
  private text = new Map<string, Map<string, QuestionText>>();
  private loaded = new Map<string, Promise<void>>();

  constructor(private fetchJson: FetchJson) {}

  async init(): Promise<Manifest> {
    if (!this.manifest) this.manifest = (await this.fetchJson('questions/manifest.json')) as Manifest;
    return this.manifest;
  }

  /** Loads core records and texts for the given categories and languages. */
  async ensure(categories: string[], langs: string[]): Promise<void> {
    await this.init();
    const known = new Set(this.manifest.categories.map((c) => c.id));
    const jobs: Promise<void>[] = [];
    for (const cat of categories) {
      if (!known.has(cat)) continue;
      jobs.push(this.load(`core/${cat}`, async (data) => {
        for (const q of data as CoreQuestion[]) this.core.set(q.id, { ...q, category: cat });
      }));
      for (const lang of new Set(langs)) {
        if (!this.manifest.languages.includes(lang)) continue;
        jobs.push(this.load(`${lang}/${cat}`, async (data) => {
          let m = this.text.get(lang);
          if (!m) this.text.set(lang, (m = new Map()));
          for (const [id, t] of Object.entries(data as Record<string, QuestionText>)) m.set(id, t);
        }));
      }
    }
    await Promise.all(jobs);
  }

  private load(key: string, apply: (data: unknown) => Promise<void>): Promise<void> {
    let p = this.loaded.get(key);
    if (!p) {
      p = this.fetchJson(`questions/${key}.json`).then(apply);
      p.catch(() => this.loaded.delete(key));
      this.loaded.set(key, p);
    }
    return p;
  }

  isLoaded(categories: string[], langs: string[]): boolean {
    return categories.every(
      (c) => this.loaded.has(`core/${c}`) && langs.every((l) => !this.manifest?.languages.includes(l) || this.loaded.has(`${l}/${c}`)),
    );
  }

  get(id: string): Question | undefined {
    return this.core.get(id);
  }

  /** Text in the first language that has it. */
  textFor(id: string, langs: string[]): { lang: string; t: QuestionText } | undefined {
    for (const lang of langs) {
      const t = this.text.get(lang)?.get(id);
      if (t) return { lang, t };
    }
    return undefined;
  }

  /** IDs of loaded questions in a category that have text in a language. */
  idsFor(category: string, lang: string): string[] {
    const texts = this.text.get(lang);
    const ids: string[] = [];
    for (const q of this.core.values()) if (q.category === category && texts?.has(q.id)) ids.push(q.id);
    return ids.sort();
  }

  categoryName(id: string, lang: string): string {
    const c = this.manifest?.categories.find((x) => x.id === id);
    return c ? (c.name[lang] ?? c.name.en ?? id) : id;
  }
}

/** Fetches bundles relative to the page, so the app works under a sub-path. */
export const browserFetch: FetchJson = async (path) => {
  const res = await fetch(new URL(path, document.baseURI));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
};
