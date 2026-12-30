# Metrics loop

The Learner turns real post numbers into rules. It has nothing to measure yet — no post has been published, because every post stops at **Waiting for you** until Henry approves it. This page is the contract for what happens when the first real numbers land.

## Input: `data/metrics.json`

```json
{
  "updated_at": "2027-01-02T18:00:00.000Z",
  "source": "manual",
  "posts": {
    "forq-001": {
      "post_id": "forq-001",
      "platform": "instagram",
      "posted_at": "2026-12-29T12:30:00.000Z",
      "live_url": "https://www.instagram.com/p/…",
      "source": "instagram_insights",
      "views": 1240,
      "likes": 64,
      "comments": 9,
      "shares": 18,
      "saves": 71,
      "watch_time_seconds": 9300,
      "duration_seconds": 12,
      "new_followers": 6,
      "fetched_at": "2027-01-02T18:00:00.000Z"
    }
  }
}
```

The full field list is in [`data/metrics.schema.json`](../data/metrics.schema.json). A row counts only when it has a `live_url` and a numeric `views`; anything else is ignored. Every number must be what the platform (or Buffer) reports — never estimated, never filled in to make a chart look full.

## Derived numbers

| name | formula |
| --- | --- |
| `save_rate` | `saves / views × 100` |
| `completion` | `watch_time_seconds / (views × duration_seconds)` |
| `share_rate` | `shares / views × 100` |
| `follow_rate` | `new_followers / views × 100` |
| `outlier_multiple` | `views / account median views` |

## Rules the Learner applies (`pipeline/learn.mjs`)

| rule | condition | output |
| --- | --- | --- |
| **Kill** | a format with **3+ posts** and median save rate < 1.0% **or** median completion < 25% **or** median views < 0.5× the account median | format on `kill_list`, measured rule status `dropped` |
| **Keep** | a format with median save rate ≥ the niche median (4.0% from the Scout corpus) | format on `keep_list`, measured rule status `active` |
| **Watch** | fewer than 3 posts, or between the keep and kill lines | measured rule status `watching` |
| **Replicate** | any post at **10×** the account median views | row in `replicate[]`: same skeleton, new words, within 24 hours |
| **Weekly review** | every run | best 3 / worst 3 posts by save rate then completion; cadence Sunday 18:00 GMT |

Measured rules are written to `data/learned.json` alongside the research rules, tagged `basis: "measured"`, and appear on the dashboard under **What it learned** and in the Research view. With zero rows the Learner writes the research rules only and says so in `note`; `measured.measured_rules` is `[]`.

## Where the numbers come from

| source | can supply | blocker |
| --- | --- | --- |
| Buffer analytics | views, likes, comments, shares, saves for connected channels | needs connected TikTok/Instagram channels and a `BUFFER_API_TOKEN`; neither exists yet |
| TikTok Business account | + watch time, new followers | needs a Business account for the posting handle |
| Instagram professional account Insights | + saves, watch time | needs a professional account for the posting handle |
| Manual | anything the apps show on screen | works from day one; put the numbers in `data/metrics.json` with `source: "manual"` |

The schema's `missing_data` block records the same gaps, so the dashboard can state them rather than hide them.

## How to ingest a reading

```bash
node pipeline/metrics-ingest.mjs --sample            # print a valid sample row
node pipeline/metrics-ingest.mjs numbers.json        # validate, merge, mark posted, run Learner + site
```

`numbers.json` can be one row, an array of rows, or `{ "posts": { "<id>": row } }`. A row is refused without a `live_url`, a numeric `views`, a known `platform`/`source`, or when its `fetched_at` is older than the reading on file. Accepted rows set `post.live_url`, `post.metrics` and `post.status = "posted"` (the live URL is the proof), then the script re-runs the Learner and rebuilds the dashboard. Rows refused are printed and left out.

## Cadence once live

1. Post at the slot time from `data/queue.json` (Buffer or native app), then record `live_url` + `posted_at` and set `post.metrics` from the first reading.
2. Re-read each post at **+24 h** and **+7 days**; update the row, bump `fetched_at`.
3. Run `node pipeline/learn.mjs` → `node pipeline/build-site.mjs`. New measured rules, keep/kill lists, replicate flags and the weekly review appear on the dashboard.
4. **Kill rule:** a format on `kill_list` gets no new briefs in the next seed pass. The seed (`pipeline/seed/forq.json`) is hand-written, so this is a one-line removal per killed format — the Learner names the format and the evidence in `kill_list`.
5. **Replicate rule:** a `replicate[]` row becomes a same-skeleton brief in the next Planner run, within 24 hours, new words only.
6. Weekly review Sunday 18:00 GMT: best 3, worst 3, keep/kill decisions recorded in `data/learned.json`.

## Tests

`tests/learn.test.mjs` pins the engine with fixture rows: empty metrics, ignored rows, kill by save rate, kill by completion, keep at/above niche median, watch under 3 posts, 10× replicate flag, and the weekly review ordering. Run `npm test`.
