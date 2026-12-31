#!/usr/bin/env node
/**
 * Metrics ingest — the one entry point for real numbers after a post goes live.
 * Validates rows against data/metrics.schema.json, merges them into data/metrics.json,
 * records the live URL on the post (a post is "posted" only with a live_url), then
 * re-runs the Learner and rebuilds the dashboard.
 *
 * Usage:
 *   node pipeline/metrics-ingest.mjs <file.json>   # one row, an array of rows, or { posts: {...} }
 *   node pipeline/metrics-ingest.mjs --sample      # print a sample row, write nothing
 *
 * A row is refused when it has no live_url, no numeric views, or an unknown platform/source.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { readJson, writeJson, appendLog, DATA, ROOT } from "./lib/util.mjs";

const SCHEMA = readJson("data/metrics.schema.json");

const SAMPLE = {
  post_id: "forq-001",
  platform: "instagram",
  posted_at: "2026-12-29T12:30:00.000Z",
  live_url: "https://www.instagram.com/p/REPLACE_ME/",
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
};

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const URL_RE = /^https?:\/\/\S+$/i;

export function validateRow(row, schema = SCHEMA) {
  const errors = [];
  if (!row || typeof row !== "object" || Array.isArray(row)) return ["row is not an object"];
  for (const [key, def] of Object.entries(schema.fields || {})) {
    const v = row[key];
    const missing = v === undefined || v === null || v === "";
    if (def.required && missing) {
      errors.push(`${key} is required`);
      continue;
    }
    if (missing) continue;
    if (def.type === "integer" && !Number.isInteger(v)) errors.push(`${key} must be an integer`);
    if (def.type === "number" && (typeof v !== "number" || !Number.isFinite(v))) errors.push(`${key} must be a number`);
    if (def.type === "string" && typeof v !== "string") errors.push(`${key} must be a string`);
    if (def.type === "url" && (typeof v !== "string" || !URL_RE.test(v))) errors.push(`${key} must be a URL`);
    if (def.type === "iso-datetime" && (typeof v !== "string" || !ISO.test(v))) errors.push(`${key} must be an ISO datetime`);
    if (def.enum && !def.enum.includes(v)) errors.push(`${key} must be one of ${def.enum.join(", ")}`);
  }
  if (typeof row.views === "number" && row.views < 0) errors.push("views must be zero or more");
  for (const k of ["likes", "comments", "shares", "saves", "new_followers"]) {
    if (row[k] !== undefined && row[k] < 0) errors.push(`${k} must be zero or more`);
  }
  if (row.views === 0 && (row.saves || 0) > 0) errors.push("saves cannot exceed views when views is 0");
  return errors;
}

export function toRows(input) {
  if (Array.isArray(input)) return input;
  if (input && typeof input === "object" && input.posts) {
    const p = input.posts;
    if (Array.isArray(p)) return p;
    return Object.entries(p).map(([k, v]) => ({ ...v, post_id: v?.post_id || k }));
  }
  if (input && typeof input === "object") return [input];
  return [];
}

export function mergeMetrics(current, rows, now = new Date().toISOString()) {
  const next = {
    updated_at: current?.updated_at ?? null,
    source: current?.source ?? null,
    note: current?.note ?? null,
    posts: { ...(current?.posts || {}) },
  };
  const accepted = [];
  const refused = [];
  for (const row of rows) {
    const errors = validateRow(row);
    if (errors.length) {
      refused.push({ post_id: row?.post_id || null, errors });
      continue;
    }
    const existing = next.posts[row.post_id];
    if (existing && existing.fetched_at && Date.parse(existing.fetched_at) > Date.parse(row.fetched_at)) {
      refused.push({ post_id: row.post_id, errors: [`older reading than the one on file (${existing.fetched_at})`] });
      continue;
    }
    next.posts[row.post_id] = { ...row };
    accepted.push(row.post_id);
  }
  next.updated_at = accepted.length ? now : next.updated_at;
  next.source = accepted.length ? [...new Set(accepted.map((id) => next.posts[id].source))].join("+") : next.source;
  return { metrics: next, accepted, refused };
}

/** Link accepted rows back onto data/posts.json so a post with a live_url is "posted". */
export function attachToPosts(posts, acceptedRows, now = new Date().toISOString()) {
  const changed = [];
  for (const row of acceptedRows) {
    const post = posts.find((p) => p.id === row.post_id);
    if (!post) continue;
    post.metrics = row;
    if (post.live_url !== row.live_url) post.live_url = row.live_url;
    if (post.status !== "posted") {
      post.status = "posted";
      post.history.push({
        at: now,
        role: "Poster",
        action: "live URL recorded — post is live",
        detail: `${row.live_url} · ${row.views} views (${row.source})`,
      });
      changed.push(post.id);
    }
  }
  return changed;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--sample")) {
    console.log(JSON.stringify(SAMPLE, null, 2));
    return;
  }
  const file = args.find((a) => !a.startsWith("--"));
  if (!file) {
    console.error("Usage: node pipeline/metrics-ingest.mjs <file.json> | --sample");
    process.exit(1);
  }
  const abs = path.isAbsolute(file) ? file : path.join(process.cwd(), file);
  const input = JSON.parse(fs.readFileSync(abs, "utf8"));
  const current = readJson("data/metrics.json", { posts: {} });
  const rows = toRows(input);
  const { metrics, accepted, refused } = mergeMetrics(current, rows);
  for (const r of refused) console.error(`Metrics refused ${r.post_id || "(no id)"}: ${r.errors.join("; ")}`);
  if (!accepted.length) {
    console.error("Nothing accepted — data/metrics.json is unchanged.");
    process.exit(1);
  }
  writeJson(path.join(DATA, "metrics.json"), metrics);
  const posts = readJson("data/posts.json", []);
  const posted = attachToPosts(posts, accepted.map((id) => metrics.posts[id]));
  writeJson(path.join(DATA, "posts.json"), posts);
  appendLog({ role: "Poster", action: "recorded live numbers", detail: `${accepted.length} posts · ${posted.length} new live · ${refused.length} refused` });
  for (const id of accepted) {
    const r = metrics.posts[id];
    console.log(`Metrics: ${id} ${r.views} views · ${r.saves ?? "—"} saves · ${r.source} · ${r.live_url}`);
  }
  execFileSync(process.execPath, [path.join(ROOT, "pipeline", "learn.mjs")], { cwd: ROOT, stdio: "inherit" });
  execFileSync(process.execPath, [path.join(ROOT, "pipeline", "build-site.mjs")], { cwd: ROOT, stdio: "inherit" });
  console.log(`Metrics ingest done: ${accepted.length} accepted, ${refused.length} refused.`);
}

if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("pipeline/metrics-ingest.mjs")) {
  main();
}
