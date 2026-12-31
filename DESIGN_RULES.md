# Design decisions log

Taste and design decisions that were not in the brief, with the options considered. One-way doors are expensive to reverse; two-way doors are cheap — reply with the labels (for example "2b, 5c") to swap any of them. Anything marked **guess** was decided without asking.

## One-way doors

| # | decision | options considered | why this one |
| --- | --- | --- | --- |
| 1 | **First app is Forq** (`food-shopping-os`), not EatUp | 1a EatUp · 1b Forq · 1c another fleet app | EatUp (`eatup-pro`) is a Windows disk-cleanup app, not a food app. Forq is the fleet's live food app with real screens and a demo week. Reversing means a new seed and corpus |
| 2 | **No post leaves the factory without `--by henry`** | 2a approve by any role · 2b only `--by henry` + `approvals.json` entry · 2c auto-post after checks | 2b. The Poster refuses to publish without an approval entry and a `BUFFER_API_TOKEN`; `approvals.json` is empty |
| 3 | **Static dashboard is the product surface** (`site/` + generated `data.js`, no framework, no build step) | 3a React/Vite app · 3b vanilla JS + generated `window.MF` | 3b. Opens from disk, works on GitHub Pages, zero dependencies at runtime, screenshots are reproducible |
| 4 | **Only roles that really run are shown** — Scout, Planner, Hooks, Slides, Checker, Captions, Poster, Learner | 4a show Slides 1/2 and a Video role as placeholders · 4b the 8 real roles | 4b. A dashboard that invents agents is lying about the system; the Studio windows read each role's real last action from `history` / `run-log.jsonl` |
| 5 | **No invented numbers** — 0 posted, 0 measured rules, 22+ research rules shown as research | 5a seed sample metrics to show the charts working · 5b empty metrics + stated gaps | 5b. `data/metrics.json` is empty; the Research view lists the three gaps; the Learner writes research rules only |
| 6 | **Listicle capped at 10 slides** (cover + 9 apps) | 6a 12 apps, 13 slides · 6b 10 slides | 6b. Buffer's TikTok photo limit is 10 images per post |
| 7 | **Sources never on slides** — caption or bio only | 7a credit line on each app slide · 7b sources in caption | 7b. Henry's 28 Dec rule; the Checker's `no_sources_on_slides` check enforces it |
| 8 | **No fake metrics in the dashboard's "What it learned"** — research rules are tagged by basis (`research`, `henry-rule`, `jonny-ugc`, `open217`) | 8a one unlabelled list · 8b labelled by basis | 8b. Henry can see which rules are evidence from the corpus and which are his own rules |
| 9 | **Forq correction recorded** | — | The brief's premise (EatUp is the food app) was wrong; flagged in the report and README |

## Two-way doors

| # | decision | options | picked | why |
| --- | --- | --- | --- | --- |
| 1 | **Theme** | 1a light only · 1b light default + dark toggle · 1c dark default | **1b** | Light is a warm paper surface that suits the food photos; the dark theme follows Henry's 9 dark-mode rules and is one click away. Swapping the default is one line |
| 2 | **Type** | 2a Inter only · 2b Anton (display) + Inter (UI) · 2c a serif for headlines | **2b** | Both OFL, bundled in `assets/fonts/`; Anton carries the slides' big-type hooks, Inter keeps the dashboard UI quiet |
| 3 | **Accent colour** | 3a Forq apricot tint for surfaces + deep green for actions + amber for waiting · 3b neutral ink only · 3c one saturated brand colour everywhere | **3a** | Colour comes from the content: Forq's app tint is apricot (`--tint: #fbf0e3`); primary actions are deep green (`#1d5c43`); amber (`#96570f`) is reserved for the waiting state. The dark listicle cover uses amber `#f2b45f` on `#14120e` |
| 4 | **Research bars** | 4a chart library · 4b CSS bars with a numeric label on every row | **4b** | No dependency, prints cleanly, numbers stay readable without hovering |
| 5 | **Listicle cover image** | 5a a person photo (the skeleton's cover) · 5b three fanned real phone screens · 5c one big phone | **5b** | No free-licence portrait was reachable (Openverse/Wikimedia rate-limited), and real screens show the apps; the fanned trio reads as a list at thumbnail size. Swap to 5a when a licensed photo is picked |
| 6 | **Which fleet apps make the list** | 6a all 13 live apps · 6b 9 apps with real screens and icons | **6b** | `slimout`'s site returned 404 and EatUp is a desktop tool; the other 9 had real screens and icons captured 29 Dec. 6a is a seed edit if Henry wants the rest |
| 7 | **Calendar layout** | 7a two months side by side at every width · 7b single column under 1900px, two columns above | **7b** | Month titles were unreadable at 1440px in 7a; full-width months read as a real calendar |
| 8 | **Waiting card copy** | 8a "waiting" inline with time · 8b "waiting for your yes" on its own line | **8b** | The gate is the point of the product; it should read as a sentence, not a tag |
| 9 | **Post detail** | 9a separate page per post · 9b right-hand drawer | **9b** | Keeps the board in view; one click to close |
| 10 | **"Post all" button** | 10a posts everything · 10b opens the gate popover explaining nothing goes out without Henry's yes | **10b** | There is no posting without approval; the button teaches the gate instead of faking an action |
| 11 | **Studio windows** | 11a one big terminal · 11b one window per role with its last real action | **11b** | Each window is a role's real output (Hooks shows forq-001's 12 scored candidates; Slides shows the latest rendered slide; Poster shows the waiting rows) |
| 12 | **Listicle slide template** | 12a dark photo slides · 12b paper-textured app cards with icon + name masthead | **12b** | Matches the skeleton's paper ground; real icons and screenshots do the colour work |
| 13 | **Data file layout** | 13a one big `factory.json` · 13b one file per role output (`research`, `posts`, `learned`, `queue`, `approvals`, `metrics`) | **13b** | Each role owns its file; diffs stay readable; the dashboard compiles them into `data.js` |

## Guesses (flag for Henry)

- **G1** — Default theme is light (1b). If the crew should live in dark mode, flip `data-theme` default in `site/index.html`.
- **G2** — Suggested handle `@forq.app` (fallback `@getforq`) is a guess, not a fact; no account exists.
- **G3** — Listicle order (Arise → Solstice) is by fleet order in `data/apps.json`, not by preference.
- **G4** — The listicle cover kicker reads "FORQ · FLEET LIST"; a neutral "FLEET LIST" is a one-word change.
- **G5** — 3 posts a day at 09:00 / 12:30 / 18:00 Europe/London was taken from the brief's slot grid; times were not tested against audience data (none exists yet).

## The 9 dark-mode rules, as applied to the dashboard's dark theme

| rule | where |
| --- | --- |
| tinted black, not pure black | `[data-theme="dark"] --bg: #0e1412` (green-tinted near-black), never `#000` |
| closer things are lighter | `--surface: #151d1a`, `--surface-2: #1b2521` step up from the page |
| sidebar dimmed | `--rail-bg: #0b100e`, below the page background |
| colours softened | `--green: #2f7d5f`, `--amber: #e0b072`, `--green-soft: #1a2a24`; no neon |
| text ~90% white | `--ink: #e9ece9` (≈91%), `--ink-2: #b3c0ba`, `--ink-3: #8b9a93` |
| thinner text | `[data-theme="dark"] body { font-weight: 400; }` vs 450 in light |
| bright images dimmed | `--img-dim: 0.92` applied to every `img` |
| thin light top edge | `--edge: inset 0 1px 0 rgba(255,255,255,.06)` + `--shadow` top highlight |
| colour from the content | tint `#1a2420`, amber from the food photos; no palette accent invented |
