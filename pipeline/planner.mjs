#!/usr/bin/env node
/**
 * Planner — turns the editorial briefs into posts in "Found", assigns the
 * 3-a-day slot grid (09:00 / 12:30 / 18:00 Europe/London) and fills the calendar.
 * It also resolves each post's skeleton source from the Scout corpus.
 *
 * Usage: node pipeline/planner.mjs [--now 2026-12-29T09:50:00Z]
 */
import { readJson, writeJson, appendLog, londonIso, londonDateStr, addDays, slotLabel, SLOT_TIMES, DATA } from "./lib/util.mjs";
import path from "node:path";

const args = process.argv.slice(2);
const nowArg = args.includes("--now") ? args[args.indexOf("--now") + 1] : null;
const now = nowArg ? new Date(nowArg) : new Date();
const seed = readJson("pipeline/seed/forq.json");
const apps = readJson("data/apps.json");
const research = readJson("data/research.json");
if (!seed || !apps || !research) throw new Error("missing seed / apps / research");

const app = apps.lines.find((l) => l.id === seed.app);
if (!app) throw new Error("app not found: " + seed.app);
const grid = app.factory.slot_times;

const nkey = (s) => String(s || "").toLowerCase().replace(/^tiktok-/, "").replace(/[^a-z0-9]/g, "");
const corpusByKey = new Map(research.posts.map((p) => [nkey(p.handle), p]));

const STATUS = { waiting: "waiting", making: "making", writing: "writing", found: "found" };
const takenSlots = new Set();

const posts = seed.briefs.map((b) => {
  let sk;
  if (String(b.skeleton_of).startsWith("fleet-")) {
    const ff = (research.fleet_formats || []).find((f) => f.id === b.skeleton_of);
    if (!ff) throw new Error(`fleet format not found for ${b.id}: ${b.skeleton_of}`);
    sk = {
      id: ff.id,
      post_id: ff.id,
      handle: "GloryOfMind (skeleton)",
      url: ff.url,
      title: "10/10 apps you must download before 2027",
      format: ff.name,
      hook_pattern: "Numbered list",
      hook: "10/10 apps you must download before 2027",
      views: null,
      save_rate: null,
      outlier_multiple: null,
    };
  } else {
    sk = corpusByKey.get(nkey(b.skeleton_of));
    if (sk) sk = { ...sk, post_id: sk.id };
  }
  if (!sk) throw new Error(`skeleton source not found for ${b.id}: ${b.skeleton_of}`);
  let slot = null;
  if (b.stage === "waiting") {
    if (!b.slot) throw new Error(`${b.id} is waiting but has no slot`);
    const iso = londonIso(b.slot.date, b.slot.time);
    if (!grid.includes(b.slot.time)) throw new Error(`${b.id} slot ${b.slot.time} is off the grid`);
    if (new Date(iso) <= now) throw new Error(`${b.id} slot ${iso} is in the past`);
    if (takenSlots.has(iso)) throw new Error(`double-booked slot ${iso}`);
    takenSlots.add(iso);
    slot = { date: b.slot.date, time: b.slot.time, iso, label: slotLabel(iso), timezone: "Europe/London" };
  }
  return {
    id: b.id,
    app: seed.app,
    batch: seed.batch,
    idea: b.idea,
    format: b.format,
    idea_key: b.idea_key,
    status: STATUS[b.stage],
    stage: b.stage,
    slot,
    channels: b.channels,
    audience: b.audience,
    argue: b.argue,
    claim: b.claim,
    question: b.question,
    send_to: b.send_to,
    skeleton: {
      post_id: sk.id,
      handle: sk.handle,
      url: sk.post_url,
      title: sk.title,
      format: sk.format,
      hook_pattern: sk.hook_pattern,
      hook: sk.hook,
      views: sk.views,
      save_rate: sk.save_rate,
      outlier_multiple: sk.outlier_multiple,
      note: b.skeleton_note,
    },
    hook_fields: b.hook_fields,
    hook: null,
    hooks_target: b.write_hooks ?? null,
    hook_planned: b.hook_planned ?? b.idea,
    slides_planned: b.slides?.length ?? null,
    slide_specs: b.slides ?? [],
    build_slides: b.build_slides ?? (b.stage === "waiting" ? b.slides?.length ?? 0 : 0),
    slides: [],
    slides_built: 0,
    checks: [],
    check_status: "pending",
    caption: null,
    metrics: null,
    live_url: null,
    sources: b.sources ?? [],
    history: [
      {
        at: now.toISOString(),
        role: "Planner",
        action: b.stage === "waiting" ? `slotted ${slot.label}` : `filed as ${STATUS[b.stage]}`,
        detail: `skeleton: ${sk.handle} · ${sk.format} · ${sk.outlier_multiple ?? "—"}x outlier`,
      },
    ],
  };
});

// ---- calendar: 7 days from today, 3 slots a day ----
const start = londonDateStr(now);
const days = [];
for (let d = 0; d < 7; d++) {
  const date = addDays(start, d);
  const slots = SLOT_TIMES.map((time) => {
    const iso = londonIso(date, time);
    const post = posts.find((p) => p.slot?.iso === iso);
    const past = new Date(iso) <= now;
    return { time, iso, label: slotLabel(iso), status: post ? "waiting" : past ? "passed" : "open", post_id: post?.id ?? null };
  });
  days.push({ date, slots });
}
const filled = days.flatMap((d) => d.slots).filter((s) => s.status === "waiting").length;
const open = days.flatMap((d) => d.slots).filter((s) => s.status === "open").length;
const calendar = { app: seed.app, timezone: "Europe/London", generated_at: now.toISOString(), grid: SLOT_TIMES, days, filled, open };

writeJson(path.join(DATA, "posts.json"), posts);
writeJson(path.join(DATA, "calendar.json"), calendar);
const byStatus = posts.reduce((a, p) => ((a[p.status] = (a[p.status] || 0) + 1), a), {});
appendLog({ role: "Planner", action: "filled calendar", detail: `${posts.length} posts · ${JSON.stringify(byStatus)} · ${filled}/${filled + open} slots filled (${start} + 6 days)` });
console.log(`Planner: ${posts.length} posts —`, byStatus);
console.log(`Calendar ${start} → ${addDays(start, 6)}: ${filled} filled, ${open} open`);
for (const p of posts.filter((x) => x.slot)) console.log("  ", p.slot.label, "·", p.format.padEnd(12), "·", p.idea);
