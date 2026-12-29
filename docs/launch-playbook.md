# Launch playbook

What has to happen before the first post goes out, who decides it, and in what order. Nothing in this playbook has been executed: the factory stops at **Waiting for you** by design, spends nothing, and has no connected accounts.

## Where things stand (29 Dec 2026)

- **Posts ready:** 7 posts for Forq are `waiting` — 6 built from the food & nutrition corpus (29 Dec 12:30 → 31 Dec 09:00) and 1 fleet listicle (`forq-016`, 31 Dec 12:30). All 7 pass the Checker's 12 checks. 0 posted.
- **Accounts:** TikTok and Instagram for Forq are both `not_connected` (see `data/apps.json → factory.channels`). No handles have been created.
- **Spend:** £0. No paid tools, no ads, no credits.
- **Approvals:** `data/approvals.json` is empty. Nothing has been approved, nothing has been posted.
- **Metrics:** `data/metrics.json` is empty. 0 measured rules; the rules shown are research rules.

## What Henry has to approve (in order)

1. **Accounts.** Create the Forq Instagram and TikTok accounts (or approve a handle so the crew can). Age gate is fine (Henry is 18). Suggested handle pattern — a guess, not a fact: `@forq.app` on both, fall back to `@getforq` / `@forq.kitchen` if taken. Do not use a personal account.
2. **Warm-up week.** Jonny UGC's rule: 3–5 dedicated creator accounts, 3 posts a day each, rotating 5–10 proven formats, **1-week non-branded warm-up** before app posts. Not built yet: the 7 waiting posts each show the app on one slide (the listicle names Forq on its cover). A non-branded warm-up week is a seed change — 9 more briefs with no app slide — that needs Henry's go-ahead before launch. `rule-warmup` is `planned`, not active.
3. **Instagram first.** Jonny UGC, 24 Dec: "if I launched a canvas UGC campaign today, I'd start on instagram, not tiktok … ig views turn into installs more consistently." Forq's first channel is Instagram; TikTok follows once its handle is confirmed. `rule-ig-first`.
4. **Posting method.** Buffer's free plan: 10 scheduled posts per channel, TikTok photo posts up to 10 images at 1080×1920 under 20 MB, web-app only, no music library, no alt text (`data/queue.json → buffer_limits`). Needs a Buffer account connected to the two handles and a `BUFFER_API_TOKEN` for any API posting. Alternative: post by hand at the slot time from `data/queue.json`.
5. **Approval per post.** Henry says yes to a post id → `node pipeline/poster.mjs approve forq-001 --by henry` → `node pipeline/poster.mjs publish --confirm-henry` (dry run without a token: prints payloads, sends nothing).
6. **Automation cadence.** The cycle (`node pipeline/run-cycle.mjs`) is not scheduled. An automation that runs it daily needs Henry's approval.

## The seven pre-post rules the first batch was built on

From Henry's TikTok distribution rules (29 Dec), the Jonny UGC playbook and OPEN-217's rules (MF-1 … MF-7):

| rule | what it means here |
| --- | --- |
| `rule-who-its-for` | caption line 1 names the viewer ("For anyone who…") |
| `rule-argue` | every post carries one claim someone could disagree with, stated in the caption |
| `rule-no-on-video-sources` | no source or credit lines on the slides; sources go in the caption |
| `rule-3-hashtags` | 3 hashtags, not 30 |
| `rule-hook-stack` | three hooks stacked: visual, text, verbal (stored on `post.hook.stack`) |
| `rule-product-is-entertainment` | the product moment is the entertainment, not an app tour |
| `rule-caption-shape` | who it's for first, arguable question, send-to line, source line, 3 hashtags |

Plus the loop rules: `rule-ig-first`, `rule-kill-rule` (kill a format under 0.5× the account median after 3 posts), `rule-replicate-10x` (a 10× outlier gets a same-skeleton follow-up within 24 h), `rule-live-url` (posted only with a live URL), `rule-weekly-review` (3 best / 3 worst every Sunday 18:00 GMT), `rule-warmup` (planned), `rule-outlier-db` (gap).

## The two research gaps that block nothing but matter

1. **50-video outlier database.** Jonny UGC's playbook is built on a database of the last 30 days' outliers (50+ videos, comment-mined for "what app is this?"). We have 15 real food & nutrition slideshow posts from Slidemill (numbers recorded 17 Dec 2026) and 14 profiles checked live 29 Dec. A live 30-day feed needs a TikTok data source; Slidemill's month pages are the free next step. Recorded in `research.json → gaps`.
2. **Comment mining.** TikTok comments need a logged-out page render that did not return comments in testing. Not wired.

## Posting checklist (once approved)

- [ ] Handle connected on Instagram (first) and TikTok.
- [ ] `data/approvals.json` has the post id with `approved_by: "henry"`.
- [ ] `node pipeline/poster.mjs publish --confirm-henry` prints the payload with the right assets and caption.
- [ ] Post at the slot time (Europe/London). Caption = `post.caption.text`; slides in order `slide-01 … slide-NN`.
- [ ] Add `live_url` + `posted_at` to `data/metrics.json` the same day; first numbers at +24 h, second reading at +7 days.
- [ ] `node pipeline/learn.mjs && node pipeline/build-site.mjs`.
