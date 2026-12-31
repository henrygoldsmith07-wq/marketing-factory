import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT, readJson, wordCount } from "../pipeline/lib/util.mjs";

const posts = readJson("data/posts.json");
const state = readJson("data/state.json");
const learned = readJson("data/learned.json");
const research = readJson("data/research.json");
const queue = readJson("data/queue.json");
const approvals = readJson("data/approvals.json");
const metrics = readJson("data/metrics.json");

test("the first cycle produced the expected Forq batch", () => {
  assert.ok(Array.isArray(posts) && posts.length === 17, "16 briefs in the seed");
  assert.equal(state.waiting, 8);
  assert.equal(state.posted, 0);
  assert.equal(state.slides_built, 48);
  assert.equal(state.checks_passed, 8);
});

test("every waiting post passed all 12 checks and has every slide rendered", () => {
  const waiting = posts.filter((p) => p.status === "waiting");
  assert.equal(waiting.length, 8);
  for (const p of waiting) {
    assert.equal(p.check_status, "passed", p.id);
    assert.equal(p.checks.length, 12, p.id);
    assert.ok(p.checks.every((c) => c.pass === true), p.id + " failed: " + p.checks.filter((c) => !c.pass).map((c) => c.id).join(","));
    assert.equal(p.slides_built, p.slides_planned, p.id);
    assert.equal(p.slides.length, p.slides_planned, p.id);
    for (const s of p.slides) {
      assert.ok(fs.existsSync(path.join(ROOT, "site", s.file)), `${p.id} missing ${s.file}`);
    }
  }
});

test("hooks, captions and sources follow the copy rules", () => {
  for (const p of posts.filter((x) => x.status === "waiting")) {
    assert.ok(p.hook?.chosen, p.id + " has a chosen hook");
    assert.ok(wordCount(p.hook.chosen) <= 8, `${p.id} hook too long: ${p.hook.chosen}`);
    assert.ok(p.hook.stack && p.hook.stack.visual && p.hook.stack.text && p.hook.stack.verbal, p.id + " hook stack");
    const c = p.caption;
    assert.ok(c && c.text, p.id + " caption");
    assert.ok(c.lines[0].startsWith("For "), p.id + " first line names who it's for");
    assert.equal(c.hashtags.length, 3, p.id + " 3 hashtags");
    assert.ok(c.source_line && c.text.includes(c.source_line), p.id + " source line in caption");
    assert.ok(c.question && c.question.endsWith("?"), p.id + " arguable question");
    assert.ok(c.send_to.startsWith("Send this to"), p.id + " send-to line");
    assert.ok(p.sources.length >= 1, p.id + " sources recorded");
  }
});

test("the Checker sent forq-006 back, auto-fixed it, re-rendered and passed it", () => {
  const p = posts.find((x) => x.id === "forq-006");
  const roles = p.history.map((h) => h.role + ": " + h.action);
  assert.ok(roles.some((r) => r.startsWith("Checker: sent it back")), "sent back entry");
  assert.ok(roles.some((r) => r.startsWith("Checker: auto-fix")), "auto-fix entry");
  assert.ok(roles.some((r) => r.startsWith("Checker: re-checked: passed")), "re-checked entry");
  assert.ok(p.history.filter((h) => h.role === "Slides").length >= 2, "re-rendered by Slides");
  assert.equal(p.check_status, "passed");
});

test("nothing is posted, approved or measured", () => {
  assert.equal(approvals.approvals.length, 0);
  assert.equal(Object.keys(metrics.posts).length, 0);
  assert.equal(posts.filter((p) => p.status === "posted" || p.live_url).length, 0);
  assert.equal(queue.gate, "waiting_for_henry");
  assert.equal(queue.waiting.length, 8);
  assert.ok(queue.waiting.every((q) => q.status === "waiting_for_henry"));
  assert.equal(learned.posts_posted_with_metrics, 0);
  assert.equal(learned.measured.measured_rules.length, 0);
  assert.ok(learned.rules.length >= 22, "research rules present");
  assert.ok(learned.rules.every((r) => r.basis !== "measured"), "no measured rules without metrics");
});

test("research keeps its sources, gaps and the fleet listicle skeleton", () => {
  assert.equal(research.posts.length, 15);
  assert.equal(research.accounts.length, 15);
  assert.ok(research.stats.verified_live_profiles >= 14);
  assert.ok(research.gaps.length >= 3);
  assert.ok(research.sources.length >= 4);
  assert.equal(research.fleet_formats.length, 1);
  assert.equal(research.fleet_formats[0].post_id, "forq-016");
  assert.equal(research.fleet_formats[0].id, "fleet-listicle");
});

test("the listicle post is complete and fits Buffer's 10-photo limit", () => {
  const p = posts.find((x) => x.id === "forq-016");
  assert.equal(p.format, "listicle");
  assert.equal(p.slides_planned, 10);
  assert.equal(p.slides_built, 10);
  assert.equal(p.slides[0].type, "listicle_cover");
  assert.equal(p.slides.filter((s) => s.type === "listicle_app").length, 9);
  assert.equal(p.slot.label, "Thu 31 Dec · 12:30");
  assert.equal(p.check_status, "passed");
});

test("Uppercut concepts are vetted free + 18+ and feed four rules", () => {
  const uc = readJson("research/uppercut-concepts.json");
  assert.equal(uc.concepts.length, 8);
  assert.equal(uc.summary.food_concepts, 8);
  assert.equal(uc.summary.by_shape["Hook + reaction"], 6);
  assert.equal(uc.summary.by_shape["Text over B-roll"], 2);
  assert.match(uc.source.vetting.age, /at least 18/);
  assert.match(uc.source.vetting.verdict, /^Adopt/);
  assert.ok(uc.concepts.every((c) => c.original && c.source && c.posted && typeof c.views === "number"));
  const rules = research.rules.filter((r) => r.basis === "uppercut");
  assert.equal(rules.length, 4);
  assert.ok(research.uppercut_concepts.concepts.length === 8);
  assert.match(rules.find((r) => r.id === "rule-ad-hook-reaction").evidence, /6 of 8/);
});

test("the dashboard data file is generated and in step with state.json", () => {
  const dataJs = fs.readFileSync(path.join(ROOT, "site", "data.js"), "utf8");
  assert.match(dataJs, /^\/\/ Generated by pipeline\/build-site\.mjs/);
  const json = JSON.parse(dataJs.replace(/^[\s\S]*?window\.MF = /, "").replace(/;\s*$/, ""));
  assert.equal(json.posts.length, 17);
  assert.equal(json.research.fleet_formats.length, 1);
  assert.equal(json.generated_at, state.generated_at);
});
