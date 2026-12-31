#!/usr/bin/env node
/**
 * Captions — writes the caption for every complete post:
 *   line 1: who it's for
 *   body: the claim and the thing to argue about
 *   question: one arguable comment prompt
 *   send line: "Send this to the friend who…"
 *   source line + photo credits (never on the slides)
 *   3 hashtags
 *
 * Usage: node pipeline/captions.mjs [--force]
 */
import { readJson, writeJson, appendLog, wordCount, DATA } from "./lib/util.mjs";
import path from "node:path";

const force = process.argv.includes("--force");
const posts = readJson("data/posts.json");
const seed = readJson("pipeline/seed/forq.json");
if (!posts || !seed) throw new Error("run planner first");
const briefs = Object.fromEntries(seed.briefs.map((b) => [b.id, b]));

const log = [];
for (const post of posts) {
  if (!["waiting", "making"].includes(post.status)) continue;
  if (post.caption && !force) continue;
  if (post.slides_built !== post.slides_planned) continue;
  const b = briefs[post.id];
  if (!b?.caption) continue;
  const audience = post.audience;
  let body = b.caption.body.trim();
  if (body.toLowerCase().startsWith(audience.toLowerCase().replace(/\.$/, ""))) {
    body = body.slice(audience.length).replace(/^[.\s]+/, "").trim();
  }
  const hashtags = b.caption.hashtags.map((h) => h.toLowerCase());
  const source_line = b.caption.source_line;
  const lines = [audience, body, post.question, post.send_to, source_line];
  const text = `${lines.join("\n")}\n${hashtags.join(" ")}`;
  post.caption = {
    lines,
    body,
    question: post.question,
    send_to: post.send_to,
    source_line,
    hashtags,
    text,
    chars: text.length,
    built_at: new Date().toISOString(),
  };
  post.history.push({ at: new Date().toISOString(), role: "Captions", action: `caption written · ${hashtags.length} hashtags`, detail: `${text.length} chars · "${audience}"` });
  log.push(`Captions: ${post.id} ${text.length} chars · ${hashtags.join(" ")} · question + send line + source`);
}
writeJson(path.join(DATA, "posts.json"), posts);
appendLog({ role: "Captions", action: "wrote captions", detail: `${log.length} captions` });
for (const l of log) console.log(l);
if (!log.length) console.log("Captions: nothing to write");
