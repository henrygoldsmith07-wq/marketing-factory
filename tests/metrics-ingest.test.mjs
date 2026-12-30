import test from "node:test";
import assert from "node:assert/strict";
import { validateRow, toRows, mergeMetrics, attachToPosts } from "../pipeline/metrics-ingest.mjs";

const row = (o = {}) => ({
  post_id: "forq-001",
  platform: "instagram",
  posted_at: "2026-12-29T12:30:00.000Z",
  live_url: "https://www.instagram.com/p/ABC123/",
  source: "manual",
  views: 1240,
  likes: 64,
  comments: 9,
  shares: 18,
  saves: 71,
  watch_time_seconds: 9300,
  duration_seconds: 12,
  new_followers: 6,
  fetched_at: "2026-12-30T18:00:00.000Z",
  ...o,
});

test("a valid row passes and a row without a live_url is refused", () => {
  assert.deepEqual(validateRow(row()), []);
  const noUrl = validateRow(row({ live_url: "" }));
  assert.ok(noUrl.some((e) => e.includes("live_url is required")));
  assert.ok(validateRow(row({ live_url: "not a url" })).some((e) => e.includes("live_url must be a URL")));
});

test("views must be an integer, platform and source must be known", () => {
  assert.ok(validateRow(row({ views: "1240" })).some((e) => e.includes("views must be an integer")));
  assert.ok(validateRow(row({ views: -5 })).some((e) => e.includes("views must be zero or more")));
  assert.ok(validateRow(row({ platform: "threads" })).some((e) => e.includes("platform must be one of")));
  assert.ok(validateRow(row({ source: "guess" })).some((e) => e.includes("source must be one of")));
  assert.ok(validateRow(row({ fetched_at: "yesterday" })).some((e) => e.includes("fetched_at must be an ISO datetime")));
});

test("toRows accepts one row, a list, or a posts map", () => {
  assert.equal(toRows(row()).length, 1);
  assert.equal(toRows([row(), row({ post_id: "forq-002" })]).length, 2);
  const mapped = toRows({ posts: { "forq-003": { ...row(), post_id: undefined } } });
  assert.equal(mapped.length, 1);
  assert.equal(mapped[0].post_id, "forq-003");
});

test("merge accepts a new reading and refuses an older one", () => {
  const first = mergeMetrics({ posts: {} }, [row()], "2026-12-30T18:00:00.000Z");
  assert.deepEqual(first.accepted, ["forq-001"]);
  assert.equal(first.metrics.posts["forq-001"].views, 1240);
  assert.equal(first.metrics.updated_at, "2026-12-30T18:00:00.000Z");
  assert.equal(first.metrics.source, "manual");

  const stale = mergeMetrics(first.metrics, [row({ views: 900, fetched_at: "2026-12-30T12:00:00.000Z" })]);
  assert.equal(stale.accepted.length, 0);
  assert.equal(stale.refused.length, 1);
  assert.equal(stale.metrics.posts["forq-001"].views, 1240);

  const fresh = mergeMetrics(first.metrics, [row({ views: 2000, fetched_at: "2026-12-31T18:00:00.000Z" })]);
  assert.equal(fresh.metrics.posts["forq-001"].views, 2000);
});

test("merge refuses a row without a live_url and keeps the rest", () => {
  const res = mergeMetrics({ posts: {} }, [row({ live_url: "" }), row({ post_id: "forq-002" })]);
  assert.deepEqual(res.accepted, ["forq-002"]);
  assert.equal(res.refused.length, 1);
  assert.equal(Object.keys(res.metrics.posts).length, 1);
});

test("attachToPosts marks the post posted, stores the live URL and writes history", () => {
  const posts = [{ id: "forq-001", status: "waiting", live_url: null, history: [] }];
  const changed = attachToPosts(posts, [row()]);
  assert.deepEqual(changed, ["forq-001"]);
  assert.equal(posts[0].status, "posted");
  assert.equal(posts[0].live_url, "https://www.instagram.com/p/ABC123/");
  assert.equal(posts[0].metrics.views, 1240);
  assert.equal(posts[0].history.at(-1).role, "Poster");
  assert.match(posts[0].history.at(-1).action, /live URL recorded/);
  const again = attachToPosts(posts, [row({ views: 2000 })]);
  assert.deepEqual(again, []);
  assert.equal(posts[0].history.length, 1);
});
