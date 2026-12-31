# marketing-factory

An agent-run TikTok / Instagram marketing factory for our own apps. Eight roles — Scout, Planner, Hooks, Slides, Checker, Captions, Poster, Learner — run as plain Node scripts over JSON files, and a static dashboard is the product surface. Every post stops at **Waiting for you**: nothing is posted and nothing is spent without Henry's yes.

First app: **Forq** (`henrygoldsmith07-wq/food-shopping-os`, https://food-shopping-os.vercel.app) — the fleet's live food app. One full cycle has been run for it.

![Board](docs/screenshots/01-board.png)

## What the first cycle produced (Forq, 29 Dec 2026)

- **17 briefs → 8 posts waiting for Henry's yes**, 3 still making (partial slides), 3 writing (partial hooks), 3 found.
- **48 slides rendered** at 1080×1920 JPEG; all 8 waiting posts pass the Checker's **12 pre-post checks**.
- **0 posted, 0 approved, 0 measured rules, £0 spent.** `data/approvals.json` and `data/metrics.json` are empty by design.
- **One real send-back:** `forq-006` failed `no_typos` ("pantrey" → pantry), the Checker auto-fixed it, Slides re-rendered it, the Checker re-checked and passed it. The history is on the post.

| post | slot (Europe/London) | format | chosen hook | slides |
| --- | --- | --- | --- | --- |
| forq-001 | Tue 29 Dec · 12:30 | slideshow | 7 dinners. One shopping list. | 6 |
| forq-002 | Tue 29 Dec · 18:00 | slideshow | 4 items you already own | 6 |
| forq-003 | Wed 30 Dec · 09:00 | reaction | 4 items you were about to buy twice | 3 |
| forq-004 | Wed 30 Dec · 12:30 | before / after | 7 dinners for about £27.30 | 5 |
| forq-005 | Wed 30 Dec · 18:00 | meme | 3 jars of cumin, 0 needed | 1 |
| forq-006 | Thu 31 Dec · 09:00 | before / after | 4 items to check before you buy | 5 |
| forq-016 | Thu 31 Dec · 12:30 | listicle | POV: your phone gets useful in 2027 | 10 |
| forq-017 | Thu 31 Dec · 18:00 | reaction | 23 items, 4 you already own | 3 |

`forq-016` is a fleet listicle — "9 apps to download before 2027" — built from the GloryOfMind skeleton (copy the shape, not the text) with nine of our own live apps, real icons and real phone screens. See [docs/launch-playbook.md](docs/launch-playbook.md) for the app list and why Slimout and EatUp are not in it.

## The pipeline roles

| role | script | reads | writes |
| --- | --- | --- | --- |
| **Scout** | `pipeline/scout.mjs` | `research/corpus.food.json`, `research/photos.json`, `data/apps.json` | `data/research.json` — stats, formats, hook patterns, outlier watch, rules, gaps, fleet formats |
| **Planner** | `pipeline/planner.mjs` | `pipeline/seed/forq.json`, `data/research.json` | `data/posts.json` — one record per brief, 3-a-day slot grid, skeleton resolved |
| **Hooks** | `pipeline/hooks.mjs` | `data/posts.json` | `post.hook` — 12 candidates scored, one chosen, visual/text/verbal stack |
| **Slides** | `pipeline/make.mjs` | `post.slide_specs`, `pipeline/lib/slide-html.mjs`, photos, app screens, fonts | 1080×1920 JPEGs in `site/media/posts/<id>/`, layout metrics on every slide |
| **Checker** | `pipeline/checker.mjs` | `data/posts.json`, `data/research.json`, dictionary | `post.checks` (12), `check_status`, history; `--fix` auto-fixes, re-renders, re-checks |
| **Captions** | `pipeline/captions.mjs` | `pipeline/seed/forq.json` | `post.caption` — who it's for, claim, arguable question, send-to line, source line, 3 hashtags |
| **Poster** | `pipeline/poster.mjs` | `data/posts.json`, `data/approvals.json` | `data/queue.json` — Buffer-ready payloads, gate `waiting_for_henry` |
| **Learner** | `pipeline/learn.mjs` | `data/metrics.json`, `data/research.json` | `data/learned.json` — research rules + measured rules (keep / kill / replicate / weekly review) |
| **Site** | `pipeline/build-site.mjs` | everything in `data/` and `research/` | `site/data.js` (`window.MF`), `data/state.json` |

`pipeline/run-cycle.mjs` runs them in order: Scout → Planner → Hooks → Slides → Checker → (Checker `--fix` if anything failed) → Captions → Checker → Poster → Learner → Site. If the final Checker still fails, the cycle stops before the Poster.

### The 12 checks

`fits_screen` · `no_typos` · `one_idea` · `easy_to_read` · `not_posted_before` · `right_size` · `hook_stack` · `who_its_for` · `one_thing_to_argue` · `skeleton_not_text` · `no_on_video_sources` · `caption_shape`

## Run it

Requires Node 20+ and Chrome installed (Playwright drives the system Chrome; no browser download). Fonts (Anton, Inter — both OFL) are bundled in `assets/fonts/`.

```bash
npm install                      # playwright-core, nspell, dictionary-en
node pipeline/run-cycle.mjs --now 2026-12-29T09:50:00Z   # one full cycle, ~4 min
npm run serve                    # dashboard at http://127.0.0.1:4173
npm test                         # unit tests + data invariants
npm run screens                  # re-capture docs/screenshots
npm run audit                    # the one scripted check for recurring miss classes (12 checks)
```

Individual steps: `npm run scout`, `planner`, `hooks`, `make`, `check`, `captions`, `poster`, `learn`, `site`.

Poster commands:

```bash
node pipeline/poster.mjs                              # show the waiting queue
node pipeline/poster.mjs approve forq-001 --by henry  # only after Henry says yes to that post id
node pipeline/poster.mjs publish --confirm-henry      # dry run; refuses without approval + BUFFER_API_TOKEN
```

## The dashboard

Static page in `site/` (no framework, no build). `pipeline/build-site.mjs` compiles the data files into `site/data.js`; the UI is `index.html`, `styles.css`, `app.js`.

| view | what it shows |
| --- | --- |
| **Board** | what it learned, the 8 agent roles, the factory card (Found → Writing → Making → Waiting for you), studio strip |
| **Overview** | the 13 live apps in the fleet, Forq active |
| **Research** | 15 real posts, 15 accounts (14 live-checked), formats ranked, hook patterns, outlier watch, fleet formats, accounts table, rules, gaps, sources |
| **Studio** | one window per role with its real last output |
| **Calendar** | December 2026 / January 2027, filled slots and open slots |
| post drawer | every slide, the 12 checks, caption, sources and full history |
| "Post all" | opens the gate popover — nothing goes out without Henry's yes |

Light theme default, dark theme toggle (follows the 9 dark-mode rules — see [DESIGN_RULES.md](DESIGN_RULES.md)).

Screenshots: [board](docs/screenshots/01-board.png) · [overview](docs/screenshots/02-overview.png) · [research](docs/screenshots/03-research.png) · [studio](docs/screenshots/04-studio.png) · [calendar](docs/screenshots/05-calendar.png) · [post drawer](docs/screenshots/06-post-detail.png) · [gate](docs/screenshots/07-gate.png) · [dark board](docs/screenshots/08-board-dark.png) · [dark research](docs/screenshots/09-research-dark.png)

## Research (real data only)

- **15 food & nutrition TikTok slideshow posts** from Slidemill's curated list; numbers recorded 17 Dec 2026, captured 29 Dec 2026.
- **15 accounts, 14 profiles checked live** on 29 Dec (followers now vs recorded).
- **Formats ranked by median save rate:** Photo grid 4.6% (1 post, 19× outlier) · One item per slide 4.5% (6 posts, 47.5×) · Infographic 3.0% (1, 32×) · Story in photos 2.7% (6, 63×).
- **Hook patterns:** POV 4.7% saved (2 posts) · Numbered list 4.0% (2) · Plain title 3.5% (11).
- **Outlier watch** (<10K followers, 500K+ views): @_heyitsphiaaa 1.6M views / 1,480 followers / 240× · @kaitlindelro 2.6M / 8,646 / 60×.
- **20 free-licence photos** (12 Unsplash, 8 Openverse CC0/CC-BY) with photographer + licence metadata; credits go in captions, never on slides.
- **Uppercut Concepts (real UGC ads from food apps, vetted free + 18+, 29 Dec):** 8 food & nutrition ads of 409 in the library — 6 of 8 are "hook + reaction" and 2 are "text over B-roll"; the oldest still pulls 81K views after 18 months (Fig, 20 Jun 2025) and the shortest runs 9 s at 316K views / 5% like rate (Olive). View counts, dates and run times read from DarkUGC; paid clip library ($49) not bought; shapes are references only, never licensed footage. `research/uppercut-concepts.json`.
- **Gaps stated on the dashboard:** 15-post corpus vs Jonny UGC's 50-video 30-day database; comment mining not wired; no post metrics yet.

## Recurring miss-class checklist (software-factory rule)

Before any PR: run `npm run audit` and paste the pass line. It covers the recurring miss classes — view mounted in the DOM, dark palette, AA contrast in both themes, every waiting post on all 12 checks, slide files on disk, a post is posted only with a live URL, state drift, `site/data.js` rebuilt, no sources on slides, caption shape, rule base. `npm test` covers the logic. Add a new line to `scripts/audit.mjs` every time a new miss ships.

## Repository map

```
pipeline/            roles + lib/util.mjs, lib/slide-html.mjs, seed/forq.json
data/                apps.json, posts.json, research.json, learned.json, queue.json,
                     approvals.json, metrics.json, metrics.schema.json, state.json, run-log.jsonl
research/            corpus.food.json, photos.json
site/                index.html, styles.css, app.js, data.js (generated), media/ (photos, app screens, posts)
scripts/             serve.mjs, screenshots.mjs
tests/               util.test.mjs, learn.test.mjs, data.test.mjs
docs/                data-model.md, metrics-loop.md, launch-playbook.md, screenshots/
assets/fonts/        Anton, Inter (OFL)
DESIGN_RULES.md      taste / design decisions log
```

## Docs

- [docs/data-model.md](docs/data-model.md) — every file and field, and how the roles hand work along.
- [docs/metrics-loop.md](docs/metrics-loop.md) — metrics schema, keep/kill/replicate rules, weekly review, data sources.
- [docs/launch-playbook.md](docs/launch-playbook.md) — what Henry has to approve: accounts, warm-up week, Instagram first, Buffer limits, automation cadence.
- [DESIGN_RULES.md](DESIGN_RULES.md) — one-way and two-way design decisions with the options considered.

## Guardrails

- **Zero spend.** No paid tools, no ads, no credits.
- **No posting without approval.** The Poster stops at Waiting for you; approval requires `--by henry`; publishing also needs a `BUFFER_API_TOKEN`, which is not configured.
- **Real data only.** Every number on the dashboard comes from a recorded source; where data does not exist the dashboard says so.
- **Copy the skeleton, never the text.** Every post links the real post it learned its shape from; the Checker's `skeleton_not_text` check compares n-grams against the source.
- **Sources in the caption, never on the slides.** Enforced by `no_on_video_sources`.
