#!/usr/bin/env node
/**
 * Poster — stops at "Waiting for you". It validates the slot queue and builds
 * Buffer-ready payloads, but it never posts without Henry's explicit approval.
 *
 * Usage:
 *   node pipeline/poster.mjs                       # show the queue (default)
 *   node pipeline/poster.mjs approve <post-id> --by henry
 *   node pipeline/poster.mjs publish --confirm-henry   # dry run: prints payloads; refuses to post
 */
import fs from "node:fs";
import path from "node:path";
import { readJson, writeJson, appendLog, londonParts, DATA, SITE } from "./lib/util.mjs";

const args = process.argv.slice(2);
const cmd = args[0] && !args[0].startsWith("--") ? args[0] : "status";
const posts = readJson("data/posts.json");
const apps = readJson("data/apps.json");
const approvals = readJson("data/approvals.json", { approvals: [] });
if (!posts) throw new Error("run planner first");
const app = apps.lines.find((l) => l.id === posts[0].app);

function waiting() {
  return posts.filter((p) => p.status === "waiting").sort((a, b) => new Date(a.slot.iso) - new Date(b.slot.iso));
}

function payloadFor(post) {
  return {
    post_id: post.id,
    app: post.app,
    channels: post.channels,
    due_at: post.slot.iso,
    due_at_london: post.slot.label,
    timezone: "Europe/London",
    is_ai_generated: true,
    caption: post.caption?.text || null,
    hashtags: post.caption?.hashtags || [],
    assets: (post.slides || []).map((s) => "site/" + s.file),
    slides: (post.slides || []).length,
    format: post.format,
    status: "waiting_for_henry",
    note: "Do not post until Henry approves this post id in data/approvals.json.",
  };
}

if (cmd === "approve") {
  const id = args[1];
  const by = args.includes("--by") ? args[args.indexOf("--by") + 1] : null;
  const post = posts.find((p) => p.id === id);
  if (!post) { console.error("Poster: no such post", id); process.exit(1); }
  if (by !== "henry") {
    console.error("Poster: approval must come from Henry. Run: node pipeline/poster.mjs approve <id> --by henry  (only after Henry says yes)");
    process.exit(1);
  }
  if (!approvals.approvals.some((a) => a.post_id === id)) {
    approvals.approvals.push({ post_id: id, approved_by: "henry", approved_at: new Date().toISOString() });
    writeJson(path.join(DATA, "approvals.json"), approvals);
    post.approved = true;
    post.history.push({ at: new Date().toISOString(), role: "Poster", action: "approved by Henry (recorded)", detail: "" });
    writeJson(path.join(DATA, "posts.json"), posts);
  }
  console.log(`Poster: ${id} marked approved by Henry. Nothing has been posted.`);
  process.exit(0);
}

if (cmd === "publish") {
  const confirm = args.includes("--confirm-henry");
  const approvedIds = new Set(approvals.approvals.filter((a) => a.approved_by === "henry").map((a) => a.post_id));
  const queue = waiting();
  const approvedQueue = queue.filter((p) => approvedIds.has(p.id));
  console.log(`Poster: ${queue.length} waiting · ${approvedQueue.length} approved by Henry`);
  if (!confirm || !approvedQueue.length) {
    console.log("Poster: stopped at Waiting for you. No post goes out without Henry's yes (approve <id> --by henry).");
    process.exit(confirm ? 1 : 0);
  }
  if (!process.env.BUFFER_API_TOKEN) {
    console.log("Poster: no BUFFER_API_TOKEN in this environment — nothing was sent. Payloads are ready in data/queue.json.");
    console.log("Poster: live posting is not wired in this release (Buffer TikTok/Instagram channels are not connected to this factory).");
    process.exit(1);
  }
  console.log("Poster: BUFFER_API_TOKEN is set, but live posting is intentionally not wired in this release. Payloads are in data/queue.json.");
  process.exit(1);
}

// default: status + write queue
const queue = waiting();
const payloads = queue.map(payloadFor);
const out = {
  generated_at: new Date().toISOString(),
  app: posts[0].app,
  gate: "waiting_for_henry",
  note: "Every post below stops at Waiting for you. Nothing posts without Henry's explicit yes for that post id.",
  channels: app?.factory?.channels || [],
  buffer_limits: { max_scheduled_per_channel: 10, tiktok_photos_max: 10, tiktok_photo_size: "1080×1920, under 20 MB", music_library: false, note: "Buffer TikTok photo posts are web-app only; no music library; no alt text." },
  approvals: approvals.approvals,
  waiting: payloads,
};
writeJson(path.join(DATA, "queue.json"), out);
appendLog({ role: "Poster", action: "queue validated", detail: `${queue.length} waiting for Henry's yes · 0 posted` });
console.log(`Poster: ${queue.length} posts waiting for Henry's yes · 0 posted`);
for (const p of payloads) console.log(`  ${p.due_at_london} · ${p.format.padEnd(12)} · ${p.post_id} · ${p.slides} slides · ${p.caption ? p.caption.length + " chars" : "no caption"}`);
console.log("Poster: queue written to data/queue.json — nothing was posted.");
