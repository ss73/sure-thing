# Sure Thing: question authoring rules

Sure Thing is a mobile trivia game where players bet coins worth 1–10 on how sure they are of each answer. Questions must suit **both English and Swedish players** and are stored in both languages.

## Output

One JSON file per category: `staging/<category>.json`, a JSON array of question objects. Run the validator until it reports no errors:

```
python3 -I tools/validate.py staging/<category>.json
```

## Question object

```json
{
  "id": "geo-001",
  "category": "geography",
  "type": "mc",
  "difficulty": 2,
  "answer_index": 0,
  "source_url": "https://en.wikipedia.org/wiki/Lake_Baikal",
  "en": {
    "text": "Which lake holds more fresh water than any other on Earth?",
    "options": ["Lake Baikal", "Lake Superior", "Lake Victoria", "Lake Tanganyika"],
    "explanation": "Lake Baikal in Siberia holds about a fifth of the world's unfrozen surface fresh water."
  },
  "sv": {
    "text": "Vilken sjö rymmer mer sötvatten än någon annan på jorden?",
    "options": ["Bajkalsjön", "Lake Superior", "Victoriasjön", "Tanganyikasjön"],
    "explanation": "Bajkalsjön i Sibirien rymmer ungefär en femtedel av jordens ofrusna sötvatten vid ytan."
  }
}
```

Fields by `type`:

| type | Meaning | Required extra fields |
| --- | --- | --- |
| `mc` | Multiple choice, exactly 4 options per language, same order in both languages | `answer_index` (0–3) |
| `tf` | True or false; `text` is a statement | `answer_bool` (true/false) |
| `hl` | Higher or lower: is the true value higher or lower than a reference? `text` asks for the quantity, e.g. "How long is the Danube?" The app shows "Higher/Lower than 2,500 km". | `answer_num` (true value), `reference_num` (the reference shown; not within ±5% of the answer, or for years at least 3 years away), `unit` |
| `ballpark` | Player sets a range on a slider; `text` asks for the number | `answer_num`, `unit`, `scale` ("linear" or "log"), `min`, `max` (slider limits, answer well inside them) |

- `unit`: one of `km`, `m`, `cm`, `km2`, `kg`, `tonnes`, `year`, `years`, `people`, `celsius`, `percent`, `count`, `minutes`, `hours`, `days`, `kmh`, `ms` (metres per second), `usd`. Nothing else: for anything counted (bones, species, episodes) use `count` and name the thing in the question text. The app formats numbers and units per language, so do NOT put the unit or number in `options`.
- `scale`: use `log` when sensible answers span several orders of magnitude (populations, distances in space), otherwise `linear`. Years are always `linear`.
- `difficulty`: 1 = most adults know or can reason it out, 2 = a keen quiz player knows it, 3 = hard but fair. Aim for about 35% / 45% / 20%.
- Optional: `max_width` to override the default ballpark width rule (high ≤ 2 × low on log scale, ≤ 10% of the slider span on linear).
- `explanation`: 1–2 short sentences shown after the reveal. Add a surprising detail where possible, not just a restatement.
- `source_url`: the page you checked the fact against. Prefer English Wikipedia (`https://en.wikipedia.org/wiki/...`). It is stored but never shown in the app.

## Content rules

1. **Original wording.** Facts can come from anywhere, but write every question, option and explanation in your own words. Never copy wording from anywhere else.
2. **Fact-check every question** against Wikipedia before you include it. For numbers (`hl`, `ballpark`) the value must come from the page you checked. Drop anything you can't confirm.
3. **Fair for both audiences.** International topics, with some Nordic ones that English players can still reason about. No US-only or UK-only trivia (state capitals, NFL, local TV). No deep fan trivia.
4. **Good for betting.** A player should be able to judge how sure they are. Prefer questions you can partly reason about. Surprising, story-like facts are best. Avoid trick wording.
5. **Stable facts only.** Avoid things that change (current champions, "the tallest building", latest records, populations without a year). If a number can change, include the year in the question.
6. **Distractors** must be plausible and clearly wrong. Avoid "Which is NOT…" (at most 3 per category). Avoid "All of the above".
7. **Swedish** must read naturally, not as a literal translation. Use a Swedish name only where Swedes actually use it (Bajkalsjön, Victoriasjön); keep the original name where that is what people say, even if a Swedish form exists in reference works (Lake Superior, not "Övre sjön"). Write numbers in Swedish style inside text ("2 500").
8. **No duplicates** within your file, and no two questions that give each other away.
9. Metric units only.

## Mix per category (target 110 questions)

About 60 `mc`, 20 `tf`, 15 `hl`, 15 `ballpark`. If the category has few good number facts, shift some `hl`/`ballpark` to `mc`, but keep at least 8 of each.

## ID prefixes

geography `geo`, history `his`, science `sci`, sports `spo`, arts `art`, entertainment `ent`, food `food`, technology `tec`. Number from 001.
