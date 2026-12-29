#!/usr/bin/env node
/**
 * Hooks — writes 12 hooks per post from 12 patterns (drawn from the Scout corpus),
 * scores them against the rules, and picks one. Posts in "writing" get only the
 * first N hooks (their real progress on the board); no pick until all 12 exist.
 *
 * Usage: node pipeline/hooks.mjs
 */
import { readJson, writeJson, appendLog, wordCount, hashString, DATA } from "./lib/util.mjs";
import path from "node:path";

const posts = readJson("data/posts.json");
const research = readJson("data/research.json");
if (!posts || !research) throw new Error("run scout + planner first");

// Pattern weights from the Scout corpus: a pattern that saves better in the niche scores higher.
const saveRate = (name) => research.hook_patterns.find((h) => h.name === name)?.median_save_rate ?? 3.5;
const PATTERN_WEIGHT = {
  plain: 1.0 + saveRate("Plain title") / 10,
  numbered: 1.0 + saveRate("Numbered list") / 10,
  pov: 1.0 + saveRate("POV") / 10,
  who: 1.25,
  number: 1.3,
  beforeafter: 1.15,
  question: 1.05,
  argue: 1.0,
  command: 0.95,
  reaction: 0.95,
  story: 0.9,
  curiosity: 0.95,
};
const PATTERNS = ["plain", "numbered", "pov", "who", "number", "beforeafter", "question", "argue", "command", "reaction", "story", "curiosity"];

export function scoreHook(pattern, text, seed) {
  const w = wordCount(text);
  const lower = text.toLowerCase();
  let score = PATTERN_WEIGHT[pattern] ?? 1;
  if (/[0-9£%]/.test(text)) score += 1.0;
  if (/\b(you|your|you're|yourself)\b/.test(lower)) score += 0.6;
  if (w <= 6) score += 0.5;
  else if (w <= 8) score += 0.15;
  else score -= 10;
  if (/^(for |pov:)/.test(lower)) score += 0.4;
  if (/\?$/.test(text)) score += 0.2;
  score += (hashString(seed + text) % 100) / 1000;
  return { score: Math.round(score * 1000) / 1000, words: w, eligible: w > 0 && w <= 8 };
}

const log = [];
let picked = 0;
let written = 0;

for (const post of posts) {
  if (post.status === "found" && !post.hook_fields) continue;
  if (post.status === "found") continue;
  const fields = post.hook_fields;
  const planned = post.hook_total ?? 12;
  const howMany = post.status === "writing" ? Math.min(post.hooks_target ?? planned, planned) : planned;

  const all = PATTERNS.map((pattern, i) => {
    const text = fields[pattern];
    const s = scoreHook(pattern, text, post.id + ":" + i);
    return { n: i + 1, pattern, text, ...s };
  });

  if (howMany < planned) {
    const partial = all.slice(0, howMany);
    post.hook = { written: howMany, total: planned, candidates: partial, chosen: null, chosen_n: null, chosen_pattern: null, chosen_score: null, stack: null };
    post.history.push({ at: new Date().toISOString(), role: "Hooks", action: `wrote ${howMany} of ${planned} hooks`, detail: partial.map((c) => c.text).join(" · ") });
    written++;
    log.push(`Hooks: ${post.id} ${howMany}/${planned}`);
    continue;
  }

  const eligible = all.filter((c) => c.eligible).sort((a, b) => b.score - a.score || a.n - b.n);
  const best = eligible[0];
  if (!best) throw new Error("no eligible hook for " + post.id);
  post.hook = {
    written: all.length,
    total: planned,
    candidates: all,
    chosen: best.text,
    chosen_n: best.n,
    chosen_pattern: best.pattern,
    chosen_score: best.score,
    stack: {
      visual: post.slides?.[0]?.photo ? `photo: ${post.slides[0].photo}` : post.slides?.[0]?.screen ? `app screen: ${post.slides[0].screen}` : "cover visual",
      text: best.text,
      verbal: post.audience,
    },
  };
  post.history.push({ at: new Date().toISOString(), role: "Hooks", action: `wrote 12 hooks, picked #${best.n} (${best.pattern})`, detail: best.text });
  picked++;
  written++;
  log.push(`Hooks: ${post.id} picked #${best.n} ${best.pattern}: "${best.text}" (score ${best.score}, ${best.words}w)`);
}

writeJson(path.join(DATA, "posts.json"), posts);
appendLog({ role: "Hooks", action: "wrote hooks", detail: `${written} posts touched · ${picked} picks` });
for (const line of log) console.log(line);
