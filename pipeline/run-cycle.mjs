#!/usr/bin/env node
/**
 * One full factory cycle:
 *   Scout → Planner → Hooks → Slides → Checker → Captions → Checker → Poster → Learner → Site.
 * Every post stops at "Waiting for you": nothing is posted, nothing is spent.
 * If the Checker sends a post back, the cycle runs the Checker's --fix pass (auto-fix,
 * re-render, re-check) before captions. If anything still fails, the cycle stops
 * before the Poster so a failing post never reaches Henry's queue.
 *
 * Usage: node pipeline/run-cycle.mjs [--now 2026-12-29T09:50:00Z]
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const nowIdx = args.indexOf("--now");
const nowArgs = nowIdx >= 0 ? ["--now", args[nowIdx + 1]] : [];

function run(label, script, extra = []) {
  const started = Date.now();
  const res = spawnSync(process.execPath, [path.join(ROOT, script), ...extra], { cwd: ROOT, stdio: "inherit" });
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`\n=== ${label} → exit ${res.status} (${secs}s) ===\n`);
  return res.status ?? 1;
}

function stop(label) {
  console.error(`Cycle stopped at ${label}: the post stays out of Henry's queue until the Checker passes.`);
  process.exit(1);
}

const plan = [
  ["Scout", "pipeline/scout.mjs", []],
  ["Planner", "pipeline/planner.mjs", nowArgs],
  ["Hooks", "pipeline/hooks.mjs", []],
  ["Slides", "pipeline/make.mjs", []],
];

for (const [label, script, extra] of plan) {
  if (run(label, script, extra) !== 0) stop(label);
}

if (run("Checker", "pipeline/checker.mjs") !== 0) {
  if (run("Checker fix", "pipeline/checker.mjs", ["--fix"]) !== 0) stop("Checker fix");
}

if (run("Captions", "pipeline/captions.mjs") !== 0) stop("Captions");
if (run("Checker final", "pipeline/checker.mjs") !== 0) stop("Checker final");
if (run("Poster", "pipeline/poster.mjs") !== 0) stop("Poster");
if (run("Learner", "pipeline/learn.mjs") !== 0) stop("Learner");
if (run("Site", "pipeline/build-site.mjs") !== 0) stop("Site");

console.log("Cycle complete: every passing post is waiting for Henry's yes. Nothing posted, nothing spent.");
