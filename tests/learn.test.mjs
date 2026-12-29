import test from "node:test";
import assert from "node:assert/strict";
import { evaluate } from "../pipeline/learn.mjs";

const post = (id, format, pattern = "plain") => ({ id, format, hook: { chosen_pattern: pattern } });
const metric = (post_id, o) => ({
  post_id,
  live_url: "https://www.tiktok.com/@forq/video/" + post_id,
  views: 1000,
  likes: 50,
  comments: 5,
  shares: 10,
  saves: 20,
  watch_time_seconds: 7500,
  new_followers: 5,
  duration_seconds: 15,
  ...o,
});

test("no metrics yet: no measured rules, no kill list, no replicate flags", () => {
  const res = evaluate({}, [post("p1", "meme")], [], 4.0);
  assert.equal(res.measured_posts, 0);
  assert.equal(res.measured_rules.length, 0);
  assert.equal(res.kill_list.length, 0);
  assert.equal(res.replicate.length, 0);
  assert.equal(res.account_median_views, null);
});

test("rows without a live_url or numeric views are ignored", () => {
  const res = evaluate(
    {
      a: metric("a", { live_url: "" }),
      b: metric("b", { views: "1000" }),
      c: metric("c", {}),
    },
    [post("a", "meme"), post("b", "meme"), post("c", "meme")],
    [],
    4.0
  );
  assert.equal(res.measured_posts, 1);
  assert.equal(res.posts[0].post_id, "c");
});

test("a format under 1% save rate after 3 posts goes on the kill list", () => {
  const all = [post("m1", "meme"), post("m2", "meme"), post("m3", "meme")];
  const metrics = {
    m1: metric("m1", { saves: 5 }),
    m2: metric("m2", { saves: 6 }),
    m3: metric("m3", { saves: 4 }),
  };
  const res = evaluate(metrics, all, [], 4.0);
  assert.equal(res.kill_list.length, 1);
  assert.equal(res.kill_list[0].format, "meme");
  const rule = res.measured_rules.find((r) => r.id === "measured-drop-meme");
  assert.equal(rule.status, "dropped");
  assert.match(rule.evidence, /n=3/);
});

test("a format with completion under 25% is killed even when saves are high", () => {
  const all = [post("r1", "reaction"), post("r2", "reaction"), post("r3", "reaction")];
  const metrics = {
    r1: metric("r1", { saves: 50, watch_time_seconds: 1500 }),
    r2: metric("r2", { saves: 60, watch_time_seconds: 1200 }),
    r3: metric("r3", { saves: 70, watch_time_seconds: 1350 }),
  };
  const res = evaluate(metrics, all, [], 4.0);
  assert.equal(res.kill_list.length, 1);
  assert.equal(res.kill_list[0].format, "reaction");
  assert.equal(res.measured_rules[0].status, "dropped");
});

test("a format at or above the niche median save rate is kept", () => {
  const all = [post("s1", "slideshow"), post("s2", "slideshow"), post("s3", "slideshow")];
  const metrics = {
    s1: metric("s1", { views: 2000, saves: 100, watch_time_seconds: 15000 }),
    s2: metric("s2", { views: 3000, saves: 150, watch_time_seconds: 22500 }),
    s3: metric("s3", { views: 4000, saves: 200, watch_time_seconds: 30000 }),
  };
  const res = evaluate(metrics, all, [], 4.0);
  assert.equal(res.keep_list.length, 1);
  assert.equal(res.keep_list[0].format, "slideshow");
  const rule = res.measured_rules.find((r) => r.id === "measured-keep-slideshow");
  assert.equal(rule.status, "active");
  assert.equal(res.account_median_views, 3000);
});

test("fewer than 3 posts in a format is only watched, never killed", () => {
  const all = [post("m1", "meme"), post("m2", "meme")];
  const metrics = { m1: metric("m1", { saves: 1 }), m2: metric("m2", { saves: 1 }) };
  const res = evaluate(metrics, all, [], 4.0);
  assert.equal(res.kill_list.length, 0);
  assert.equal(res.keep_list.length, 0);
  assert.equal(res.measured_rules[0].status, "watching");
});

test("a post 10x above the account median is flagged to replicate within 24 hours", () => {
  const all = [post("p1", "story", "pov"), post("p2", "story", "pov"), post("p3", "story", "pov")];
  const metrics = {
    p1: metric("p1", { views: 1000, saves: 30 }),
    p2: metric("p2", { views: 1000, saves: 30 }),
    p3: metric("p3", { views: 12000, saves: 600 }),
  };
  const res = evaluate(metrics, all, [], 4.0);
  assert.equal(res.replicate.length, 1);
  assert.equal(res.replicate[0].post_id, "p3");
  assert.equal(res.replicate[0].outlier_multiple, 12);
  assert.equal(res.replicate[0].format, "story");
  assert.match(res.replicate[0].rule, /within 24 hours/);
});

test("weekly review names the best and worst posts by save rate then completion", () => {
  const all = [post("w1", "meme"), post("w2", "meme"), post("w3", "meme")];
  const metrics = {
    w1: metric("w1", { saves: 10 }),
    w2: metric("w2", { saves: 50 }),
    w3: metric("w3", { saves: 90 }),
  };
  const res = evaluate(metrics, all, [], 4.0);
  assert.equal(res.weekly_review.best[0].post_id, "w3");
  assert.equal(res.weekly_review.worst[0].post_id, "w1");
  assert.equal(res.weekly_review.cadence, "Sunday 18:00 GMT");
});
