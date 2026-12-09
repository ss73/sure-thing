# Sure Thing — confidence trivia game spec

Last updated 2026-12-09 · Stellan

Sure Thing (working title) is a mobile-first trivia game where players bet numbered coins on how sure they are of each answer. It's an installable web app (PWA). Every player uses their own phone, joins by scanning a QR code, and the game runs peer-to-peer from a static website with no game server.

v1.0, implemented. Decisions still needed are listed under **Open questions**. The question bank lives in [`content/`](content/README.md).

## Overview and goals

The game rewards knowing how well you know something, not just knowing it. Before each answer is revealed, players choose which of their coins (worth 1 to 10) to put on their answer. A right answer keeps the coin's value and a wrong one loses it.

**Target situation:** 2 to 8 friends, each with a phone, playing for 10 to 30 minutes, or one person playing solo. Nobody installs anything and nobody needs an account.

**Design principles**

- **Zero setup:** open a URL, scan a QR code, play. It works in Safari on iOS and Chrome on Android.
- **No backend:** the app is static files on a host like GitHub Pages. Game state lives on the players' phones.
- **Host is a player:** the person who creates the game plays like everyone else. The only extra things they can do are set up the game and move on to the next question.
- **Automated question reader:** the app picks, shows and reveals questions, so nobody sits out a round.
- **Phone as private screen:** your bet stays hidden until everyone has locked in.

**Non-goals for v1:** online matchmaking with strangers, accounts, leaderboards across games, and question editing inside the app.

**Look and feel:** playful casino style. Coins look and sound like chips, colours are bold, and the reveal is animated so it feels rewarding. The working title stays Sure Thing.

**Tagline:** "Know what you know. Bet on it." Check the name and tagline in trademark registers (EUIPO, the Swedish PRV, USPTO) before launch.

## Core rules

A game has 10, 20 or 30 questions. Each player gets one set of coins worth $1 to $10 for every 10 questions, all in one pool, and must use each coin exactly once. The highest total at the end wins.

1. **Setup:** the host picks up to 5 categories and a length of 10, 20 or 30 questions. Questions are drawn evenly across the chosen categories.
2. **Question:** every phone shows the same question and its answer options at the same time.
3. **Bet:** each player picks an answer and one unused coin from their pool, then taps **Lock in**. Other players see only that you have locked in, not your answer or coin.
4. **Reveal:** when everyone has locked in, or the timer runs out, every phone shows the correct answer, a short explanation if there is one, and what everyone bet.
5. **Score:** a coin on the right answer adds its value to your score. A coin on a wrong answer is lost.
6. **Next:** the host taps **Next question**.
7. **End:** after the last question the final ranking is shown.

With one pool, players can save high coins for categories they know well. For example, in a 30-question game a player holds three $10 coins and can spend all three on Geography.

**Scoring numbers**

| Game length | Coins per player | Maximum score |
| --- | --- | --- |
| 10 questions | 10: one each of $1 to $10 | $55 |
| 20 questions | 20: two each of $1 to $10 | $110 |
| 30 questions | 30: three each of $1 to $10 | $165 |

On the last question only one coin is left, so only the answer is chosen.

**Timer:** default 30 seconds per question, which the host can change or turn off. If a player has not locked in when time runs out, their lowest unused coin is placed on "no answer" and lost.

**Ballpark questions:** each player sets a range, such as 4,000 to 8,000 km, of any width. In a group game, only the narrowest range that contains the answer scores its coin; every other range scores nothing. Equal narrowest ranges all score. A range that contains the answer but loses to a narrower one is not counted as wrong, so the overconfidence penalty doesn't apply to it. Width is measured on the question's own scale (see below).

**Ties:** equal totals are broken by the number of correct answers, then by the coin values on correct answers from highest down. If still equal, players share the place.

**Optional variant, off by default:** "Overconfidence penalty". A wrong coin worth $8 or more subtracts half its value, rounded down.

## Solo play

One player can play alone on one phone. It uses the same rules, coin pool and question formats, and is part of v1.

- **Start:** **Play solo** on the home screen goes straight to setup. There is no QR code or lobby, and no connection is made.
- **Offline:** once the app and question files are cached, solo works without internet.
- **Pace:** the answer is revealed as soon as the player locks in, and the player taps **Next**. The timer is off by default.
- **Ballpark questions:** with nobody to race, a range is correct if it contains the answer and is within the width limit: a high value at most 2 times the low value on a log scale, or at most 10% of the slider's span on a linear scale. A question can set its own limit in `max_width`. Solo play only offers spreads within the limit, so a range can't be too wide to win.
- **Results:** score out of the maximum, correct answers, and the Dunning–Kruger verdict. Personal bests per game length are kept on the phone.

**Build note:** solo runs the same game engine as a group game, with the host and the only player on one phone and the network layer switched off. This also makes the rules easy to test without several phones.

## Dunning–Kruger verdict

Every game ends with each player placed on the popular "confidence versus competence" curve, with a playful verdict. It's part of v1, in solo and group games.

**What is measured.** Every player has to use every coin, so their average coin is always the same. The verdict therefore measures how well coins were placed, not how big they were.

- **Accuracy (A):** share of questions answered correctly, from 0 to 1.
- **Coin sense (c):** how well a player put their high coins on the questions they got right, from 0 to 1. It compares their score with the lowest and highest score possible from the same coins and the same number of right answers. 1 means the highest coins all went on right answers. About 0.5 is what random coin choices give. With no right answers, or all of them right, c is 0.5.

```latex
c = \frac{S - S_{\min}}{S_{\max} - S_{\min}}
```

Here S is the player's score. Sₘᵢₙ is the score if their lowest coins had been on their right answers, and Sₘₐₓ the score if their highest coins had been.

**Position on the curve:** p = 0.5 × A + 0.5 × c, from 0 (far left) to 1 (far right). The weights and zone limits are starting values to tune in playtests.

| Position p | Zone on the curve | Typical player |
| --- | --- | --- |
| 0 to 0.25 | Peak of Mount Stupid | Few right answers, and high coins on wrong ones |
| 0.25 to 0.45 | Valley of Despair | Few right answers, but low coins on the wrong ones: knows what they don't know |
| 0.45 to 0.75 | Slope of Enlightenment | Decent accuracy and fair coin sense |
| 0.75 to 1 | Plateau of Sustainability | High accuracy, and high coins on the right answers |

**End screen:** the curve is drawn with every player as a named dot at their position. Below it, each player gets their zone and two plain facts, for example "Right on 7 of 10" and "Coin sense 72%". In solo, the phone also shows where the player landed in their previous games.

**Tone:** the curve with the early peak is a popular version, not what Dunning and Kruger's 1999 study showed. A short "About this chart" note says so. Zone names are interface text and are translated like everything else.

## Questions and categories

Questions are static JSON files shipped with the site and cached by the service worker. Each question has one language-neutral record (answer, numbers, source) and a text record for each language it has been written in.

**Question formats**

| Format | Player chooses | Correct when |
| --- | --- | --- |
| Multiple choice | 1 of 4 options, in an order shuffled once per game | The chosen option is right |
| True or false | True or False | The choice is right |
| Higher or lower | Whether a value is higher or lower than a given reference | The choice is right |
| Ballpark | A guess and a spread either side of it (see below) | Group: the range is the narrowest that contains the answer. Solo: it contains the answer and is within the width limit. |

**Ballpark input:** the player sets a guess and a spread, and the range runs from guess minus spread to guess plus spread.

- **Guess:** a large number with − and + buttons (hold to repeat, faster the longer it's held), a one-knob slider for coarse moves, and tap-to-type for an exact figure. The slider shows the range as a band.
- **Spread:** a row of chips. On a linear scale, half-widths in 1-2-5 steps from about 1/250 of the slider's span to a quarter of it, plus **Exact** for whole-number units such as years. On a log scale, factors ×1.1, ×1.25, ×1.5, ×2, ×3, ×5, ×10, so the range runs from guess ÷ f to guess × f. Solo play offers only spreads within the width limit, the widest allowed one included. The range is clipped to the slider's limits.

Each question sets the slider's limits and whether the scale is linear or logarithmic. A log scale suits answers like populations or distances, which span several orders of magnitude. Range width is measured on the same scale, so on a log scale 1,000 to 2,000 counts as as narrow as 100,000 to 200,000.

**Starter categories:** Geography, History, Science and nature, Sports and leisure, Arts and literature, Film, TV and music, Food and drink, Technology. The host can pick any 1 to 5 of them.

**Content target for v1:** at least 100 questions per category, each in both English and Swedish, so a group can play several 30-question games without repeats. Each phone remembers which question IDs it has seen, and the host's phone avoids repeating them where it can.

### Localization

**Recommendation: shared questions with optional translations, plus language-only questions.** Every question has an ID and a language-neutral record. Its text lives in one file per language. A question can be played in a language only if it has text in that language.

- **Why not separate question sets per language:** an answer or a fact has to be corrected in every copy, and players with different languages can't play the same question.
- **Why not require a translation of every question:** good trivia is often local, such as Swedish TV or Swedish history. Those questions should exist in Swedish only, without an English copy.
- **What this allows:** the host picks the game's question language from all available languages, and questions are drawn from that language. Each phone shows a question in its own system language when a translation exists, and in the game language otherwise. The interface always follows the phone's language.

**Storage:** questions are written and kept in one JSON file per category (`content/staging/`). A build step loads them into a SQLite database, `questions.sqlite`, which has one language-neutral `question` table and one `question_text` row per question and language. A build script exports small JSON bundles for the app:

```text
questions/manifest.json           categories, languages, counts, content version
questions/core/geography.json     language-neutral records
questions/en/geography.json       English wording, by question ID
questions/sv/geography.json       Swedish wording, by question ID
locales/en.json, locales/sv.json  interface text
```

**Why export instead of running SQLite in the browser:** the sqlite-wasm library is roughly 1 MB before compression, and the phone would also have to download the whole database. Exported bundles are a few kilobytes per category, and combining categories into a game is a simple filter in JavaScript. sqlite-wasm with browser storage (OPFS) becomes worth it later, for players' own questions saved on the phone.

**Difficulty:** every question has `difficulty` 1, 2 or 3. 1 means most adults know it or can reason it out, 2 means a keen quiz player knows it, and 3 means hard but fair. The host's phone uses it to balance a game, and the setup screen can offer an easier or harder mix later.

**Core record (ballpark example)**

```json
{
  "id": "geo-0142",
  "type": "ballpark",
  "difficulty": 2,
  "answer_num": 6650,
  "unit": "km",
  "scale": "log",
  "min": 100,
  "max": 20000
}
```

**Text record, Swedish**

```json
{
  "geo-0142": {
    "text": "Hur lång är Nilen, i km?",
    "explanation": "Mätningarna varierar mellan cirka 6 650 och 7 088 km."
  }
}
```

Multiple choice keeps `answerIndex` in the core record and the option words in the text records. True or false keeps a boolean `answer`. Higher or lower keeps `reference` and `answer` ("higher" or "lower"). Numbers stay metric in the core record and are formatted per language with `Intl.NumberFormat`, so Swedish shows "6 650" and English "6,650".

**Interface text:** one JSON file per language using ICU message format, so plurals and word order can differ by language. Adding a language means adding one interface file plus any question text files. Missing interface strings fall back to English.

**Sourcing:** every question is written for Sure Thing in its own words, in English and Swedish, fact-checked against Wikipedia, and approved by a person before release. Every question keeps a `source` link in the database so it can be checked. Source links are not exported and never shown or linked in the app, since links out of the app could be abused.

## Game flow and screens

```mermaid
flowchart LR
    create["Create game<br/>shows join QR (host)"] --> lobby["Lobby<br/>players scan QR"]
    lobby --> setup["Setup<br/>categories, length (host)"]
    setup --> question["Question shown<br/>on every phone"]
    question --> bet["Bet and lock in<br/>answer + one coin"]
    bet --> reveal["Reveal and score<br/>answer, all bets"]
    reveal --> last{"Last question?"}
    last -- "no · host taps Next" --> question
    last -- yes --> final["Final ranking<br/>D–K curve, ranking"]
```

*The app runs every question; the host only taps Next. Create game, Setup and the Next tap are host only.*

Nobody waits for a person to read questions out. The app shows each question and reveals it as soon as everyone has locked in. Then it waits for the host to tap Next.

| Screen | Who sees it | Contents |
| --- | --- | --- |
| Home | Everyone | Name field, Play solo, **Create game**, **Join game** (opens the camera), short how-to-play |
| Lobby | Everyone | Join QR code on the host's phone, player list with connection status, **Start** for the host |
| Setup | Host edits, others watch | Categories (up to 5), length (10, 20 or 30), timer, optional variants |
| Question | Everyone | Category, question number, question text, answer options, the coin pool with used coins greyed out, **Lock in**, timer, who has locked in |
| Reveal | Everyone | Correct answer and explanation, each player's answer and coin, score changes, **Next question** for the host |
| Final ranking | Everyone | Ranking, the Dunning–Kruger curve with every player on it, each player's zone, correct answers, best bet, **Play again** with the same players |

## Networking

Phones talk directly over WebRTC data channels, in a star with the host's phone in the middle. Every phone needs an internet connection, on Wi-Fi or mobile data, and players don't have to be on the same network.

**Handshake:** before two browsers can talk directly, they must swap connection details. The game uses free public relays only for that step, such as Nostr relays, public MQTT brokers or BitTorrent trackers, as the Trystero library does. The handshake is encrypted with the room secret from the QR code. No game data passes through the relays.

**Relay redundancy:** the app tries several relays at once and uses the first that works. The relay list is a config file, so a relay that shuts down can be replaced without code changes.

**Connecting across networks:** phones on different networks use public STUN servers to find their public address. Some carrier and corporate networks block direct connections entirely. Those need a TURN relay, which is not free. v1 doesn't include TURN: a player who can't connect sees a clear message suggesting they switch network, for example to Wi-Fi. The TURN server can be added later in the config.

**Join QR code:** a URL such as `https://<site>/#j=<roomId>.<secret>`. Because it is a normal link, players can scan it with the phone's camera app. The part after `#` is never sent to the web host.

**Game sync**

- The host's phone holds the authoritative game state and sends every change to all players.
- Every message has a sequence number. A player who misses one asks for the full state.
- A player who drops out (phone locked, network change) rejoins automatically with the player ID saved on their phone. Their coins and score are kept.
- If the host drops out, the game pauses on all phones. If the host isn't back within 60 seconds, the connected player who joined earliest becomes host. Every phone keeps a copy of the game state after each reveal, so the new host restarts the current question and play continues. The old host can rejoin as a player.

**Fair play:** players send a hash of their bet first and the bet itself only after everyone has locked in, so the host's phone can't see bets early. The host's phone does know the answers, and the question files are public, so a determined player could cheat. That's acceptable for a game among friends.

## Technical architecture

The whole app is a static single-page Progressive Web App, built to a `dist/` folder and published to GitHub Pages or any static file host.

| Part | Proposed choice | Notes |
| --- | --- | --- |
| Language and build | TypeScript, Vite | Builds to plain static files |
| UI | Svelte or Preact | Small bundle; aim for under 150 KB gzipped, question files excluded |
| P2P | WebRTC data channels, Trystero or a thin wrapper of our own | Signalling as described under Networking |
| QR code display | A small QR generator library | Join link |
| QR code scanning | BarcodeDetector where available, otherwise a JavaScript decoder such as jsQR | iOS Safari has no BarcodeDetector |
| Offline | Service worker caches the app and question files | Fast reloads; joining a game still needs internet |
| Local storage | IndexedDB or localStorage | Player name, player ID, questions already seen |
| Screen awake | Screen Wake Lock API | Stops phones locking mid-game, which drops the connection |

**Game state, held on the host's phone**

- Settings: categories, game length, question language, timer, optional variants
- Players: ID, name, colour, connected or not, coins still unused, score
- Question list for the game, decided at the start from a random seed
- Current question index, phase (question, revealing, finished) and the bets for it

**Messages**

| Message | From | Purpose |
| --- | --- | --- |
| `join` | Player | Name, player ID, app version |
| `lobby` | Host | Player list and settings |
| `start` | Host | Question list and settings for the game |
| `question` | Host | Question index, start time, deadline |
| `commit` | Player | Hash of answer, coin and a random salt |
| `locked` | Host | Who has locked in so far |
| `reveal-request` | Host | Asks all players to send their actual bets |
| `bet` | Player | Answer (an option, or low and high values for ballpark), coin and salt, checked against the hash |
| `result` | Host | Correct answer, every bet, new scores |
| `next`, `end` | Host | Move on, or finish the game |
| `state` | Host | Full state, for a player who rejoins or missed a message |
| `ping` | Both | Detects dropped connections every 5 seconds |

All players load the same versions of the question files, so `start` only sends question IDs.

## Installable app (PWA)

Sure Thing is a Progressive Web App. It runs in the browser straight from the join link, and players can add it to their home screen so it opens full screen like a native app. It is not published in the App Store or Google Play in v1.

**Web app manifest** (`manifest.webmanifest`):

| Field | Value |
| --- | --- |
| `name` / `short_name` | Sure Thing |
| `start_url` / `scope` | `./`, relative, so the app also works under a GitHub Pages sub-path |
| `display` | `standalone` |
| `orientation` | `portrait` |
| `theme_color` / `background_color` | From the casino palette; `background_color` is also the Android splash screen |
| `lang` | `en`, with the interface following the phone's language at runtime |
| `icons` | See the table below |

**Icons**

| File | Size | Used by |
| --- | --- | --- |
| `icons/icon-192.png` | 192 × 192 | Android home screen and app switcher |
| `icons/icon-512.png` | 512 × 512 | Android splash screen and install prompt |
| `icons/icon-maskable-512.png` | 512 × 512, `"purpose": "maskable"` | Android adaptive icons (circle, squircle). The logo stays inside the central 80% safe zone on a full-bleed background. |
| `icons/apple-touch-icon.png` | 180 × 180, no transparency | iOS home screen, via `<link rel="apple-touch-icon">` |
| `favicon.svg` and `favicon.ico` (32 × 32) | | Browser tab |

All icons are generated from one SVG master in the repository.

**iOS specifics**

- `<meta name="apple-mobile-web-app-capable" content="yes">`, `apple-mobile-web-app-title` and `apple-mobile-web-app-status-bar-style` so the app opens full screen with the right name.
- iOS shows no install prompt. The home screen shows a one-time hint: "Add to Home Screen" from Safari's Share menu, with a picture.
- iOS launch images (`apple-touch-startup-image` per screen size) are left out of v1. iOS shows the background colour while loading.

**Service worker**

- Precaches the app shell and the question bundles, so solo play works offline and reloads are fast.
- A new version is downloaded in the background. The app offers "Update available" on the home screen and never reloads during a game.
- Chrome's install criteria are met: HTTPS (GitHub Pages provides it), a manifest with 192 and 512 px icons, and a service worker with a fetch handler.

**Join links and the installed app:** scanning a join QR code with the camera opens the link in the browser. On iOS it always opens in Safari, not the installed app; on Android it may open the installed app. The game works the same in both. On iOS the installed app and Safari keep separate storage, so a player may have to type their name once in each.

## Non-functional requirements

| Area | Requirement |
| --- | --- |
| Devices | iOS Safari 16+ and Chrome for Android, the last 2 major versions. Portrait, 360 px wide and up. |
| Touch | Tap targets at least 44 × 44 px. Coins and answers can be chosen with one thumb. |
| Speed | First load under 3 seconds on 4G. A move by one player shows on the other phones within 500 ms on the same Wi-Fi. |
| Players | 1 (solo) or 2 to 8 per game, to be tested at 8 |
| Accessibility | WCAG 2.2 AA contrast, screen reader labels, never colour alone to show right or wrong, follows the phone's text size |
| Language | Interface text in separate language files from the start. Question files per language. |
| Privacy | Internet required on every phone. No accounts, no analytics, no cookies. Only the player name is shared, and only with players in the same game. |
| Robustness | A phone that locks or switches network for up to 60 seconds rejoins without losing coins or score. |

## Open questions

Add a question here when one comes up, and record the answer under **Decisions**.

None right now.

### Decisions

| Date | Decision |
| --- | --- |
| 2026-12-09 | Internet is required on every phone. Public relays handle only the connection handshake. Players don't need to share a network. |
| 2026-12-09 | One coin pool per game: a set of $1 to $10 for every 10 questions, used in any order. |
| 2026-12-09 | v1 formats: multiple choice, true or false, higher or lower, and ballpark, where the narrowest range containing the answer scores. |
| 2026-12-09 | Fully localizable from the start, beginning with English and Swedish. Questions are shared records with per-language text, plus questions in one language only. |
| 2026-12-09 | Solo play is part of v1. |
| 2026-12-09 | Ballpark: a range is correct if it contains the answer and is within the width limit (default 2× on log scale, 10% of slider on linear, per-question override), measured on the question's own scale. In group games the narrowest correct range scores double. |
| 2026-12-09 | Host picks the question language; each phone shows a translation into its system language where one exists. |
| 2026-12-09 | No TURN relay in v1. A wrong coin is just lost. 30-second timer, adjustable. 2 to 8 players. |
| 2026-12-09 | Host handover after 60 seconds offline is part of v1. |
| 2026-12-09 | v1 questions are AI-drafted in our own words and checked by a person. Own and community questions later. |
| 2026-12-09 | TV or laptop screen later, not v1. Playful casino look; Sure Thing stays the working title. |
| 2026-12-09 | Ballpark bonus: the narrowest correct range's coin counts double. |
| 2026-12-09 | Tagline: "Know what you know. Bet on it.", pending a trademark check. |
| 2026-12-09 | The Dunning–Kruger verdict is part of v1, in solo and group games. |
| 2026-12-09 | Sure Thing is an installable PWA with icons for Android (192, 512, maskable 512) and iOS (180 apple-touch-icon). No app store release in v1. |
| 2026-12-09 | The game may become commercial, so all content must be our own. Questions are written in our own words and fact-checked against Wikipedia. At least 100 per category in English and Swedish. Questions are kept in per-category JSON files, built into SQLite, with JSON bundles exported for the app. Source links are stored but not shown in the app. |
| 2026-12-09 | v1 built with TypeScript, Vite, Svelte 5, Trystero (nostr strategy) and vite-plugin-pwa. Deployed to GitHub Pages by a GitHub Actions workflow that also builds the question bundles. |
| 2026-12-09 | Every host message carries the full public game state (it is small), tagged with what changed (lobby, start, question, locked, result, end, state). A player who misses a message is corrected by the next one or by a `sync` request; `pong` carries the sequence number. Bets are still sent only as hashes until the host asks for them. |
| 2026-12-09 | Interface text files live in `src/locales/` and are bundled with the app, so the interface works offline without extra requests. |
| 2026-12-09 | Lobby and Setup are separate screens; players can join during either. After the game starts only known players can rejoin. |
| 2026-12-09 | Ballpark ranges can be any width (dragging the band between the handles moves the whole range). In group games only the narrowest range containing the answer scores, at face value; ties all score. Solo keeps the width limit, shown as a warning. Replaces the earlier width cap and double-score bonus for group games. |
| 2026-12-09 | Ballpark input is a guess plus a spread chip instead of a two-handle slider, which was too fiddly on a phone. Spreads are a fixed set, so equal-width ties are common; ties all score. Replaces typed low and high values. |
| 2026-12-09 | Haptic feedback, on by default with an on/off setting next to Sound, and off when the phone asks for reduced motion. Android uses the Vibration API: taps for answer and coin, a pattern for lock-in, and different patterns for right and wrong. iOS Safari has no Vibration API; it gets a light system tick on answer, coin and lock-in through a native switch control (iOS 18+). |
| 2026-12-09 | A missed question (timeout or a bet the host can't verify) loses the lowest unused coin and never triggers the overconfidence penalty. If a host takes over and no candidate does, the next player in join order tries 20 seconds later. |

## Later ideas, not in v1

- **Debate round:** after everyone locks in, one player argues their answer, then players may switch to a lower coin.
- **Back another player:** once answers are shown but before the right one is revealed, put a spare coin on another player's answer.
- **Team mode** for larger groups and classrooms.
- **Your own question****s:** write your own questions in the app, save them on the phone, and export or import them as files.
- **Community packs:** players submit questions, which are reviewed before they're added.
- **TV or laptop screen:** a browser joins as a spectator and shows the question, timer, reveal and scores. v1 messages should already allow this, so no protocol change is needed later.
