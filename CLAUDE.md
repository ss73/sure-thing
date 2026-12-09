# Sure Thing

A mobile-first trivia game where players bet numbered coins ($1–$10) on how sure they are of each answer. It is an installable PWA that runs peer-to-peer (WebRTC) from a static host such as GitHub Pages, with no game server. Players join by scanning the host's QR code. It also has solo play and a Dunning–Kruger verdict at the end.

`SPEC.md` is the full specification: rules, formats, networking, PWA, decisions log. Read it before designing or building anything. When a decision changes, update the spec and add a dated row to its **Decisions** table.

## Status (2026-12-09)

- Spec: draft v0.2, no open questions.
- Question bank: done. 894 questions in 8 categories (at least 108 each), in English and Swedish. See `content/`.
- App: not started. Proposed stack in the spec: TypeScript, Vite, Svelte or Preact, Trystero-style signalling over public relays.

## Layout

| Path | What |
| --- | --- |
| `SPEC.md` | Game specification |
| `content/README.md` | Question bank layout and commands |
| `content/AUTHORING.md` | Rules and JSON format for writing questions |
| `content/REVIEW.md` | Questions flagged for a human fact-check |
| `content/staging/<category>.json` | **The questions.** Edit here. |
| `content/tools/` | validate, build_db, check_sources, export_bundles (Python 3 standard library plus curl) |
| `content/questions.sqlite`, `content/dist/` | Built, not committed. Rebuild with the commands in `content/README.md`. |

## Rules for this project

- **Staging files are the source of truth.** Never delete or regenerate `content/staging/*.json` when building. The database and bundles are rebuilt from them.
- **All content is our own.** The game may become commercial. Write every question in original wording and fact-check it against Wikipedia. Don't copy from quiz databases or APIs, and don't name any in docs, code or commits.
- **Source links stay out of the app.** `source_url` is stored for fact-checking but never exported, shown or linked in the app.
- Run `validate.py` after every edit to staging.
- The Wikipedia API rate-limits quickly (HTTP 429). Keep requests batched and slow; `check_sources.py` already retries with backoff.
