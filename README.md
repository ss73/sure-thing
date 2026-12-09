# Sure Thing

**Know what you know. Bet on it.**

A mobile-first trivia game where you bet numbered coins ($1–$10) on how sure you are of each answer. Play solo, or with 2–8 friends, each on their own phone: the host shows a QR code, the others scan it, and the phones talk peer-to-peer over WebRTC. There is no game server. At the end, everyone lands on the confidence-versus-competence curve.

It's an installable PWA served as static files. Solo play works offline once it has loaded.

See [`SPEC.md`](SPEC.md) for the full rules and design, and [`content/README.md`](content/README.md) for the question bank.

## Develop

Needs Node 22+ and Python 3 (for the question bank tools).

```sh
npm install
npm run content     # validate content/staging, build SQLite, export bundles to public/questions
npm run dev         # http://localhost:5173
npm test            # engine, protocol and i18n unit tests (vitest)
npm run check       # type check (svelte-check)
npm run build       # production build in dist/
npx playwright install chromium && npm run build && npm run e2e   # browser tests
```

`e2e/group.spec.ts` plays a real two-phone game through the public relays, so it needs internet.

## Layout

| Path | What |
| --- | --- |
| `src/lib/engine/` | Rules, scoring, question selection, Dunning–Kruger verdict, and the authoritative host game. No UI or network code. |
| `src/lib/net/` | Protocol, per-phone game node (host and player roles, rejoin, host handover), Trystero transport |
| `src/screens/`, `src/components/` | Svelte 5 interface |
| `src/locales/` | Interface text (ICU message format), one file per language |
| `public/config.json` | Relays and STUN/TURN servers, read at runtime |
| `assets/icon.svg` | Master icon; `npm run icons` renders every size into `public/` |
| `content/` | Question bank (see its README) |

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`: it builds the question bundles, runs the tests, builds the app and publishes `dist/` to GitHub Pages. The app uses relative paths, so it works under any sub-path.
