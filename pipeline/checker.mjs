#!/usr/bin/env node
/**
 * Checker — the gate before "Waiting for you". Runs the pre-post checks on every
 * complete post: fits the screen, no typos, one idea, easy to read, not posted
 * before, right size, hook stack, who it's for, one thing to argue about,
 * skeleton-not-text, no sources on the slides, caption shape.
 *
 * Usage:
 *   node pipeline/checker.mjs            # check, report, exit 1 on any failure
 *   node pipeline/checker.mjs --fix      # send back, auto-fix typos/long lines, re-render, re-check
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import nspell from "nspell";
import dictionary from "dictionary-en";
import { readJson, writeJson, appendLog, wordCount, norm, overlapCount, contrastRatio, DATA, ROOT } from "./lib/util.mjs";

const ALLOW = new Set(["chilli", "forq", "tiktok", "instagram", "unsplash", "openverse", "wikimedia", "traybake", "chickpeas", "chickpea", "fajitas", "teriyaki", "tofu", "pantry", "pov", "airfryer", "cc", "vercel", "os", "wjec", "ics", "sixthstep", "draftwise", "levelled", "uk", "ai"]);
const STRING_KEYS = ["headline", "sub", "big", "foot", "kicker", "before_text", "after_text", "bottom", "before_label", "after_label", "app_name", "tagline", "body"];
const FORMAT_RANGE = { slideshow: [4, 8], before_after: [4, 6], reaction: [2, 4], meme: [1, 2], story: [3, 8], listicle: [4, 10] };

export async function loadSpell() {
  const dict = await new Promise((resolve, reject) => dictionary((err, d) => (err ? reject(err) : resolve(d))));
  return nspell(dict);
}

export function spellWords(text) {
  const out = [];
  for (const raw of String(text || "").split(/[^A-Za-z']+/)) {
    const w = raw.replace(/^'+|'+$/g, "").replace(/'s$/i, "").toLowerCase();
    if (w.length < 2 || /\d/.test(w)) continue;
    out.push(w);
  }
  return out;
}

export function unknownWords(text, sp) {
  const bad = new Map();
  for (const w of spellWords(text)) {
    if (ALLOW.has(w)) continue;
    if (sp.correct(w)) continue;
    if (!bad.has(w)) bad.set(w, sp.suggest(w).slice(0, 3));
  }
  return bad;
}

function jpegSize(file) {
  const buf = fs.readFileSync(file);
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

function specStrings(post) {
  const out = [];
  for (const [i, spec] of (post.slide_specs || []).entries()) {
    for (const k of STRING_KEYS) if (typeof spec[k] === "string") out.push({ where: `slide ${i + 1} ${k}`, text: spec[k], specIndex: i, key: k });
  }
  return out;
}

export function checkPost(post, ctx) {
  const { sp, posts, research } = ctx;
  const checks = [];
  const add = (id, label, pass, detail) => checks.push({ id, label, pass: !!pass, detail });
  const complete = post.slides_built > 0 && post.slides_built === post.slides_planned;

  // 1. fits the screen (measured in the browser at render time)
  {
    const problems = [];
    for (const s of post.slides || []) {
      const m = s.metrics;
      if (!m) { problems.push(`slide ${s.n}: no metrics`); continue; }
      if (m.overflowX || m.overflowY) problems.push(`slide ${s.n}: overflow`);
      for (const t of m.texts) {
        const rightLimit = t.rightSafe ? 1080 - t.rightSafe : 1024;
        if (t.x < 54) problems.push(`slide ${s.n} ${t.role}: x=${t.x}`);
        if (t.x + t.w > rightLimit + 4) problems.push(`slide ${s.n} ${t.role}: right=${t.x + t.w} > ${rightLimit}`);
        if (t.y < 96) problems.push(`slide ${s.n} ${t.role}: top=${t.y}`);
        if (t.y + t.h > 1790) problems.push(`slide ${s.n} ${t.role}: bottom=${t.y + t.h}`);
        if (t.role === "headline" && t.fontSize < 64) problems.push(`slide ${s.n} headline font ${t.fontSize}px`);
        if ((t.role === "sub" || t.role === "kicker" || t.role === "brand") && t.fontSize < 24) problems.push(`slide ${s.n} ${t.role} font ${t.fontSize}px`);
      }
      if (m.texts.length > 6) problems.push(`slide ${s.n}: ${m.texts.length} text blocks`);
    }
    add("fits_screen", "Fits the screen", problems.length === 0, problems.length ? problems.slice(0, 4).join("; ") : `${post.slides?.length || 0} slides measured at 1080×1920, all text inside the safe area`);
  }

  // 2. no typos
  {
    const bad = new Map();
    const allText = [...specStrings(post).map((x) => x.text), post.hook?.chosen || "", ...(post.caption?.lines ? post.caption.lines.slice(0, 4) : [])].join(" \n ");
    for (const [w, sug] of unknownWords(allText, sp)) bad.set(w, sug);
    add("no_typos", "No typos", bad.size === 0, bad.size ? [...bad.entries()].map(([w, s]) => `"${w}" → ${s.length ? s.join("/") : "no suggestion"}`).join("; ") : "dictionary check passed");
  }

  // 3. one idea
  {
    const range = FORMAT_RANGE[post.format] || [1, 10];
    const problems = [];
    if (!post.idea_key) problems.push("no idea_key");
    const cw = wordCount(post.claim);
    if (cw < 4 || cw > 18) problems.push(`claim is ${cw} words`);
    if (post.slides_planned < range[0] || post.slides_planned > range[1]) problems.push(`${post.format} has ${post.slides_planned} slides (want ${range[0]}–${range[1]})`);
    add("one_idea", "One idea", problems.length === 0, problems.length ? problems.join("; ") : `${post.format}, ${post.slides_planned} slides, claim: "${post.claim}"`);
  }

  // 4. easy to read
  {
    const problems = [];
    for (const [i, spec] of (post.slide_specs || []).entries()) {
      const n = i + 1;
      const headlineTexts = [];
      if (["cover", "reaction", "meme"].includes(spec.type)) headlineTexts.push(post.hook?.chosen || "");
      if (spec.type === "list_item" || spec.type === "app" || spec.type === "end") headlineTexts.push(spec.headline || "");
      if (spec.type === "text_card") headlineTexts.push(spec.headline || "");
      if (spec.type === "before_after") headlineTexts.push(spec.before_text || "", spec.after_text || "");
      if (spec.type === "meme") headlineTexts.push(spec.bottom || "");
      if (spec.type === "listicle_app") {
        headlineTexts.push(spec.app_name || "");
        if (wordCount(spec.tagline || "") > 6) problems.push(`slide ${n} tagline ${wordCount(spec.tagline)} words: "${spec.tagline}"`);
        const bw = wordCount(spec.body || "");
        if (bw < 10 || bw > 48) problems.push(`slide ${n} body ${bw} words`);
      }
      for (const h of headlineTexts) if (wordCount(h) > 8) problems.push(`slide ${n} headline ${wordCount(h)} words: "${h}"`);
      const subs = [spec.sub, spec.foot, spec.tagline, spec.bottom && spec.type !== "meme" ? spec.bottom : ""].filter(Boolean);
      for (const s of subs) if (wordCount(s) > 10) problems.push(`slide ${n} sub line ${wordCount(s)} words: "${s}"`);
    }
    for (const s of post.slides || []) {
      for (const t of s.metrics?.texts || []) {
        if (!t.fg || !t.bg) continue;
        const ratio = contrastRatio(t.fg, t.bg);
        const min = t.role === "headline" ? 3 : 3.5;
        if (ratio < min) problems.push(`slide ${s.n} ${t.role} contrast ${ratio.toFixed(1)}`);
      }
    }
    add("easy_to_read", "Easy to read", problems.length === 0, problems.length ? problems.slice(0, 4).join("; ") : "8 words or less on every headline; contrast 3:1+ on every text block");
  }

  // 5. not posted before
  {
    const mine = norm(post.hook?.chosen || post.idea);
    const clashes = [];
    for (const o of posts) {
      if (o.id === post.id) continue;
      if (!["waiting", "posted", "making"].includes(o.status)) continue;
      if (o.idea_key === post.idea_key) clashes.push(`${o.id}: same idea_key`);
      const theirs = norm(o.hook?.chosen || o.idea);
      if (theirs === mine) clashes.push(`${o.id}: same hook`);
    }
    add("not_posted_before", "Not posted before", clashes.length === 0, clashes.length ? clashes.join("; ") : "no duplicate idea or hook in this batch");
  }

  // 6. right size
  {
    const problems = [];
    const total = post.slides_planned || 0;
    if (total > 10) problems.push(`${total} slides (TikTok photo limit via Buffer is 10)`);
    for (const s of post.slides || []) {
      const abs = path.join(ROOT, "site", s.file);
      if (!fs.existsSync(abs)) { problems.push(`slide ${s.n}: file missing`); continue; }
      const size = fs.statSync(abs).size;
      if (size > 20 * 1024 * 1024) problems.push(`slide ${s.n}: ${(size / 1048576).toFixed(1)} MB > 20 MB`);
      const dim = jpegSize(abs);
      if (!dim || dim.width !== 1080 || dim.height !== 1920) problems.push(`slide ${s.n}: ${dim ? dim.width + "×" + dim.height : "unreadable"}`);
    }
    add("right_size", "Right size", problems.length === 0, problems.length ? problems.slice(0, 4).join("; ") : `${post.slides?.length || 0} JPEG slides at 1080×1920, each under 20 MB`);
  }

  // 7. hook stack (visual, text, verbal)
  {
    const h = post.hook;
    const ok = h?.chosen && h?.stack?.visual && h?.stack?.text === h.chosen && h?.stack?.verbal;
    add("hook_stack", "Three hooks stacked", ok, ok ? `visual: ${h.stack.visual} · text: ${h.stack.text} · verbal: ${h.stack.verbal}` : "missing visual, text or verbal hook");
  }

  // 8. who it's for in the first line
  {
    const audienceOk = /^(for (anyone|you|people|everyone|students|couples|families|parents)|if you|pov: you)/i.test(post.audience || "");
    const capOk = !post.caption || post.caption.lines?.[0] === post.audience;
    add("who_its_for", "Who it's for in the first line", audienceOk && capOk, !audienceOk ? `audience: "${post.audience}"` : !capOk ? "caption first line differs from audience" : `"${post.audience}"`);
  }

  // 9. one thing to argue about
  {
    const w = wordCount(post.argue);
    const inCaption = !post.caption || norm(post.caption.text).includes(norm(post.argue));
    add("one_thing_to_argue", "One thing to argue about", w >= 5 && w <= 16 && inCaption, w < 5 || w > 16 ? `argue is ${w} words` : !inCaption ? "argue line missing from caption" : `"${post.argue}"`);
  }

  // 10. skeleton, not text
  {
    const isFleet = String(post.skeleton.post_id).startsWith("fleet-");
    const ff = isFleet ? (research.fleet_formats || []).find((f) => f.id === post.skeleton.post_id) : null;
    const sk = isFleet ? ff : research.posts.find((p) => p.id === post.skeleton.post_id);
    const problems = [];
    if (!sk) problems.push("skeleton source not in corpus");
    else {
      const h = post.hook?.chosen || "";
      const skHook = isFleet ? "10/10 apps you must download before 2027" : sk.hook;
      if (norm(h) === norm(skHook)) problems.push("hook is the skeleton's hook word for word");
      if (overlapCount(h, skHook, 4) > 0) problems.push("4-word run copied from the skeleton hook");
      if (!isFleet && overlapCount(h, sk.title, 4) > 0) problems.push("4-word run copied from the skeleton title");
    }
    add("skeleton_not_text", "Skeleton, not text", problems.length === 0, problems.length ? problems.join("; ") : isFleet ? `shape copied from ${ff.source.split("—")[1]?.trim() || ff.name}; no shared 4-word run` : `shape copied from ${post.skeleton.handle} (${post.skeleton.format}, ${post.skeleton.outlier_multiple ?? "—"}x outlier); no shared 4-word run`);
  }

  // 11. no sources on the slides
  {
    const problems = [];
    const texts = [...specStrings(post).map((x) => x.text), post.hook?.chosen || ""];
    for (const t of texts) {
      if (/(https?:\/\/|www\.|\.com\b|\.org\b|sources?:|unsplash|wikimedia|openverse|cc by|@[a-z0-9_]{2,})/i.test(t)) problems.push(`"${t.slice(0, 40)}"`);
    }
    add("no_on_video_sources", "No sources on the slides", problems.length === 0, problems.length ? `source-like text on slide: ${problems.slice(0, 3).join(", ")}` : "sources and photo credits live in the caption only");
  }

  // 12. caption shape
  {
    if (!post.caption) {
      add("caption_shape", "Caption shape (3 hashtags, question, source)", true, "caption not built yet — Captions runs after the first pass");
    } else {
      const c = post.caption;
      const problems = [];
      if (c.hashtags.length !== 3) problems.push(`${c.hashtags.length} hashtags`);
      for (const h of c.hashtags) if (!/^#[a-z0-9]+$/.test(h)) problems.push(`bad hashtag ${h}`);
      if (!c.text.trimEnd().endsWith(c.hashtags.join(" "))) problems.push("hashtags must close the caption");
      if (!/Source[s]?:/.test(c.text)) problems.push("no source line");
      if (!c.text.includes("?")) problems.push("no arguable question");
      if (c.send_to && !c.text.includes(c.send_to)) problems.push("no send-this-to line");
      if (c.text.length > 560) problems.push(`caption ${c.text.length} chars (>560)`);
      if (/\p{Extended_Pictographic}/u.test(c.text)) problems.push("emoji in caption");
      add("caption_shape", "Caption shape (3 hashtags, question, source)", problems.length === 0, problems.length ? problems.join("; ") : `${c.text.length} chars · ${c.hashtags.join(" ")} · question + send line + source`);
    }
  }

  return { checks, passed: checks.every((c) => c.pass), failed: checks.filter((c) => !c.pass) };
}

function replaceInPost(post, from, to) {
  const re = new RegExp(`\\b${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
  let changed = 0;
  const sub = (s) => {
    if (typeof s !== "string") return s;
    const n = s.replace(re, to);
    if (n !== s) changed++;
    return n;
  };
  for (const spec of post.slide_specs || []) for (const k of STRING_KEYS) if (spec[k]) spec[k] = sub(spec[k]);
  if (post.hook) {
    post.hook.chosen = sub(post.hook.chosen);
    if (post.hook.stack) { post.hook.stack.text = sub(post.hook.stack.text); }
    for (const c of post.hook.candidates || []) c.text = sub(c.text);
  }
  for (const k of Object.keys(post.hook_fields || {})) post.hook_fields[k] = sub(post.hook_fields[k]);
  if (post.caption) { post.caption.text = sub(post.caption.text); post.caption.body = sub(post.caption.body); }
  return changed;
}

function trimLine(line, max = 8) {
  const fillers = ["actually", "really", "just", "very", "simply", "literally", "tonight's", "right now"];
  let out = line;
  for (const f of fillers) {
    if (wordCount(out) <= max) break;
    out = out.replace(new RegExp(`\\b${f}\\b`, "i"), "").replace(/\s{2,}/g, " ").trim();
  }
  const ws = out.split(/\s+/);
  if (ws.length > max) out = ws.slice(0, max).join(" ");
  return out;
}

export function applyFixes(post, sp) {
  const fixes = [];
  const bad = new Map();
  const allText = [...specStrings(post).map((x) => x.text), post.hook?.chosen || ""].join(" \n ");
  for (const [w, sug] of unknownWords(allText, sp)) bad.set(w, sug);
  for (const [w, sug] of bad) {
    if (sug.length && sug[0][0].toLowerCase() === w[0].toLowerCase()) {
      replaceInPost(post, w, sug[0]);
      fixes.push(`typo "${w}" → "${sug[0]}"`);
    }
  }
  for (const [i, spec] of (post.slide_specs || []).entries()) {
    const check = (key, max) => {
      if (typeof spec[key] === "string" && wordCount(spec[key]) > max) {
        const before = spec[key];
        spec[key] = trimLine(before, max);
        fixes.push(`slide ${i + 1} ${key} trimmed: "${before}" → "${spec[key]}"`);
      }
    };
    if (["list_item", "app", "end", "text_card"].includes(spec.type)) check("headline", 8);
    if (spec.type === "before_after") { check("before_text", 8); check("after_text", 8); }
    if (spec.type === "meme") check("bottom", 8);
    check("sub", 10);
    check("foot", 10);
  }
  const chosenW = wordCount(post.hook?.chosen || "");
  if (chosenW > 8) {
    const before = post.hook.chosen;
    post.hook.chosen = trimLine(before, 8);
    if (post.hook.stack) post.hook.stack.text = post.hook.chosen;
    fixes.push(`hook trimmed: "${before}" → "${post.hook.chosen}"`);
  }
  return fixes;
}

async function main() {
  const fix = process.argv.includes("--fix");
  const sp = await loadSpell();
  const research = readJson("data/research.json");
  let posts = readJson("data/posts.json");
  if (!posts || !research) throw new Error("run scout + planner first");

  const log = [];
  let failedCount = 0;
  for (const post of posts) {
    if (post.status === "found" || post.status === "writing") continue;
    const complete = post.slides_built > 0 && post.slides_built === post.slides_planned;
    if (!complete) continue;

    let res = checkPost(post, { sp, posts, research });
    if (!res.passed && fix) {
      const reasons = res.failed.map((f) => `${f.id}: ${f.detail}`).join(" | ");
      post.history.push({ at: new Date().toISOString(), role: "Checker", action: "sent it back", detail: reasons });
      log.push(`Checker: ${post.id} sent back — ${reasons}`);
      const fixes = applyFixes(post, sp);
      post.history.push({ at: new Date().toISOString(), role: "Checker", action: `auto-fix: ${fixes.join("; ") || "no automatic fix"}`, detail: "" });
      log.push(`Checker: ${post.id} fixed — ${fixes.join("; ")}`);
      writeJson(path.join(DATA, "posts.json"), posts);
      execFileSync(process.execPath, [path.join(ROOT, "pipeline", "make.mjs"), "--only", post.id, "--force"], { cwd: ROOT, stdio: "pipe" });
      posts = readJson("data/posts.json");
      const again = posts.find((p) => p.id === post.id);
      res = checkPost(again, { sp, posts, research });
      again.history.push({ at: new Date().toISOString(), role: "Checker", action: res.passed ? "re-checked: passed" : "re-checked: still failing", detail: res.failed.map((f) => f.id).join(", ") });
      log.push(`Checker: ${post.id} re-check → ${res.passed ? "PASS" : "FAIL"}`);
    }

    const target = posts.find((p) => p.id === post.id);
    target.checks = res.checks;
    target.check_status = res.passed ? "passed" : "sent_back";
    if (res.passed) {
      if (target.status === "making") target.status = "waiting";
      if (!target.history.some((h) => h.role === "Checker" && h.action.startsWith("passed") && h.detail === res.checks.length + " checks")) {
        target.history.push({ at: new Date().toISOString(), role: "Checker", action: `passed ${res.checks.length} checks`, detail: `${res.checks.length} checks` });
      }
    } else {
      if (target.status === "waiting") target.status = "making";
      failedCount++;
      log.push(`Checker: ${post.id} FAIL — ${res.failed.map((f) => `${f.id}: ${f.detail}`).join(" | ")}`);
    }
    if (res.passed) log.push(`Checker: ${post.id} PASS (${res.checks.length} checks)`);
  }

  writeJson(path.join(DATA, "posts.json"), posts);
  appendLog({ role: "Checker", action: fix ? "checked + fixed" : "checked", detail: `${log.length} events · ${failedCount} failing` });
  for (const l of log) console.log(l);
  if (failedCount > 0) process.exitCode = 1;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("pipeline/checker.mjs")) {
  await main();
}
