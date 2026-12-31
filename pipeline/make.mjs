#!/usr/bin/env node
/**
 * Slides — renders each built slide from HTML to a 1080×1920 JPEG with headless
 * Chrome, and records the text layout (position, size, colour) for the Checker.
 * Posts in "making" only build the first N slides; their remaining slides stay empty.
 *
 * Usage: node pipeline/make.mjs [--only forq-008] [--force]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import { readJson, writeJson, appendLog, fileUrl, DATA, POST_MEDIA } from "./lib/util.mjs";
import { slideHtml } from "./lib/slide-html.mjs";

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const force = args.includes("--force");
const posts = readJson("data/posts.json");
if (!posts) throw new Error("run planner first");

const todo = posts.filter((p) => ["waiting", "making"].includes(p.status) && p.slide_specs?.length && (!only || p.id === only));
if (!todo.length) {
  console.log("Slides: nothing to build");
  process.exit(0);
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, headless: true } : { channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
const tmpDir = path.join(os.tmpdir(), "mf-slides");
fs.mkdirSync(tmpDir, { recursive: true });

const log = [];
for (const post of todo) {
  const total = post.slide_specs.length;
  const build = Math.min(post.build_slides ?? total, total);
  const outDir = path.join(POST_MEDIA, post.id);
  fs.mkdirSync(outDir, { recursive: true });
  const existing = new Map((post.slides || []).map((s) => [s.n, s]));
  const slides = [];
  for (let i = 0; i < build; i++) {
    const spec = post.slide_specs[i];
    const n = i + 1;
    if (!force && existing.has(n) && fs.existsSync(path.join(outDir, `slide-${String(n).padStart(2, "0")}.jpg`))) {
      slides.push(existing.get(n));
      continue;
    }
    const html = slideHtml(spec, { post, index: i, total });
    const tmp = path.join(tmpDir, `${post.id}-${n}.html`);
    fs.writeFileSync(tmp, html);
    await page.goto(fileUrl(tmp), { waitUntil: "load" });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.images].map((img) =>
          img.complete && img.naturalWidth > 0 ? true : new Promise((r) => { img.onload = r; img.onerror = r; })
        )
      );
    });
    await page.waitForTimeout(100);
    const metrics = await page.evaluate(() => {
      const slide = document.querySelector(".slide");
      const sb = slide.getBoundingClientRect();
      const texts = [...slide.querySelectorAll("[data-measure]")].map((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          role: el.dataset.role,
          text: el.innerText.replace(/\s+/g, " ").trim(),
          x: Math.round(r.left - sb.left),
          y: Math.round(r.top - sb.top),
          w: Math.round(r.width),
          h: Math.round(r.height),
          fontSize: Math.round(parseFloat(cs.fontSize)),
          fg: el.dataset.fg || null,
          bg: el.dataset.bg || null,
          rightSafe: el.dataset.rightSafe ? Number(el.dataset.rightSafe) : null,
        };
      });
      return {
        bg: slide.dataset.bg,
        overflowX: slide.scrollWidth > 1080,
        overflowY: slide.scrollHeight > 1920,
        texts,
      };
    });
    const rel = `media/posts/${post.id}/slide-${String(n).padStart(2, "0")}.jpg`;
    await page.screenshot({ path: path.join(outDir, `slide-${String(n).padStart(2, "0")}.jpg`), type: "jpeg", quality: 88, clip: { x: 0, y: 0, width: 1080, height: 1920 } });
    let headline = "";
    let sub = "";
    if (spec.type === "cover" || spec.type === "reaction" || spec.type === "meme") headline = post.hook?.chosen || post.hook_planned;
    else if (spec.type === "listicle_cover") { headline = post.hook?.chosen || post.hook_planned; sub = spec.sub || ""; }
    else if (spec.type === "listicle_app") { headline = spec.app_name || ""; sub = spec.tagline || ""; }
    else if (spec.type === "before_after") { headline = `${spec.before_text} → ${spec.after_text}`; sub = ""; }
    else if (spec.type === "text_card") { headline = `${spec.big} ${spec.headline}`; sub = spec.sub || ""; }
    else { headline = spec.headline || ""; sub = spec.sub || ""; }
    slides.push({ n, type: spec.type, file: rel, headline, sub, metrics });
  }
  post.slides = slides;
  post.slides_built = slides.length;
  post.history.push({ at: new Date().toISOString(), role: "Slides", action: `rendered ${slides.length} of ${total} slides`, detail: slides.map((s) => s.type).join(" · ") });
  writeJson(path.join(outDir, "manifest.json"), { post_id: post.id, generated_at: new Date().toISOString(), slides });
  log.push(`Slides: ${post.id} ${slides.length}/${total} (${slides.map((s) => s.type).join(", ")})`);
}
await browser.close();
writeJson(path.join(DATA, "posts.json"), posts);
appendLog({ role: "Slides", action: "rendered slides", detail: log.map((l) => l.replace("Slides: ", "")).join(" · ") });
for (const l of log) console.log(l);
