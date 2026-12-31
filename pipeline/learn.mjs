#!/usr/bin/env node
/**
 * Learn — the metrics loop. Reads data/metrics.json (views, likes, comments,
 * shares, saves, watch time, new followers per posted post) and updates
 * "What it learned":
 *   keep what people finish and save; drop what they scroll past;
 *   kill a format under 0.5× the account median after 3 posts;
 *   flag any post 10× above the account median for a same-skeleton follow-up in 24 h.
 * With no posted posts it writes the research rules only and says so.
 *
 * Usage: node pipeline/learn.mjs
 */
import path from "node:path";
import { readJson, writeJson, appendLog, median, DATA } from "./lib/util.mjs";

const posts = readJson("data/posts.json") || [];
const research = readJson("data/research.json");
const metrics = readJson("data/metrics.json", { posts: {} });
if (!research) throw new Error("run scout first");

const NICHE_MEDIAN_SAVE = research.stats.median_save_rate_recorded ?? 4.0;

export function evaluate(metricPosts, allPosts, researchRules, nicheMedianSave = 4.0) {
  const rows = Object.values(metricPosts || {}).filter((m) => m && m.live_url && typeof m.views === "number");
  const postById = new Map(allPosts.map((p) => [p.id, p]));
  const enriched = rows.map((m) => {
    const p = postById.get(m.post_id);
    const save_rate = m.views ? (m.saves / m.views) * 100 : null;
    const completion = m.watch_time_seconds && m.views && m.duration_seconds ? m.watch_time_seconds / (m.views * m.duration_seconds) : null;
    const share_rate = m.views ? (m.shares / m.views) * 100 : null;
    const follow_rate = m.views ? (m.new_followers / m.views) * 100 : null;
    return { ...m, format: p?.format || m.format || "unknown", hook_pattern: p?.hook?.chosen_pattern || m.hook_pattern || "unknown", save_rate, completion, share_rate, follow_rate };
  });
  const accountMedian = median(enriched.map((r) => r.views));
  for (const r of enriched) r.outlier_multiple = accountMedian ? r.views / accountMedian : null;

  const measured = [];
  const byFormat = new Map();
  for (const r of enriched) {
    if (!byFormat.has(r.format)) byFormat.set(r.format, []);
    byFormat.get(r.format).push(r);
  }
  const kill_list = [];
  const keep_list = [];
  for (const [format, list] of byFormat) {
    const medSave = median(list.map((r) => r.save_rate));
    const medComp = median(list.map((r) => r.completion));
    const medViews = median(list.map((r) => r.views));
    const multiple = accountMedian ? medViews / accountMedian : null;
    const evidence = `n=${list.length} · median save ${medSave?.toFixed(1)}% · completion ${medComp == null ? "n/a" : Math.round(medComp * 100) + "%"} · ${multiple?.toFixed(2)}× account median (${accountMedian} views)`;
    if (list.length >= 3 && ((medSave != null && medSave < 1.0) || (medComp != null && medComp < 0.25) || (multiple != null && multiple < 0.5))) {
      kill_list.push({ format, reason: "under 0.5× account median or save < 1% / completion < 25% after 3 posts", evidence });
      measured.push({ id: `measured-drop-${format}`, text: `Drop ${format} posts`, basis: "measured", status: "dropped", evidence });
    } else if (medSave != null && medSave >= nicheMedianSave) {
      keep_list.push({ format, evidence });
      measured.push({ id: `measured-keep-${format}`, text: `Keep ${format} posts`, basis: "measured", status: "active", evidence });
    } else {
      measured.push({ id: `measured-watch-${format}`, text: `Watch ${format} posts`, basis: "measured", status: "watching", evidence });
    }
  }
  const replicate = enriched
    .filter((r) => r.outlier_multiple != null && r.outlier_multiple >= 10)
    .map((r) => ({ post_id: r.post_id, format: r.format, views: r.views, outlier_multiple: Math.round(r.outlier_multiple * 10) / 10, rule: "copy the skeleton, not the text, within 24 hours" }));

  const sorted = [...enriched].sort((a, b) => (b.save_rate ?? 0) - (a.save_rate ?? 0) || (b.completion ?? 0) - (a.completion ?? 0));
  const weekly_review = {
    cadence: "Sunday 18:00 GMT",
    best: sorted.slice(0, 3).map((r) => ({ post_id: r.post_id, format: r.format, views: r.views, save_rate: r.save_rate, completion: r.completion })),
    worst: sorted.slice(-3).reverse().map((r) => ({ post_id: r.post_id, format: r.format, views: r.views, save_rate: r.save_rate, completion: r.completion })),
  };

  return {
    measured_posts: enriched.length,
    account_median_views: accountMedian,
    niche_median_save_rate: nicheMedianSave,
    measured_rules: measured,
    keep_list,
    kill_list,
    replicate,
    weekly_review,
    posts: enriched,
  };
}

export function run() {
const result = evaluate(metrics.posts, posts, research.rules, NICHE_MEDIAN_SAVE);
const measuredCount = result.measured_posts;

const learned = {
  generated_at: new Date().toISOString(),
  app: research.app,
  posts_posted_with_metrics: measuredCount,
  note:
    measuredCount === 0
      ? "No post has been published yet: every post stops at Waiting for you until Henry approves it. The rules below are the research rules the first batch was built on. Measured rules appear here as soon as real numbers arrive in data/metrics.json."
      : `${measuredCount} posted posts with metrics. Measured rules below are computed from them.`,
  rules: [
    ...research.rules.map((r) => ({ ...r, status: r.status || "active" })),
    ...result.measured_rules,
  ],
  measured: {
    posts: result.posts,
    measured_rules: result.measured_rules,
    account_median_views: result.account_median_views,
    niche_median_save_rate: result.niche_median_save_rate,
    keep_list: result.keep_list,
    kill_list: result.kill_list,
    replicate: result.replicate,
    weekly_review: result.weekly_review,
  },
  metrics_source: metrics.source || null,
  metrics_updated_at: metrics.updated_at || null,
};

writeJson(path.join(DATA, "learned.json"), learned);
appendLog({ role: "Learner", action: measuredCount ? "evaluated metrics" : "research rules only", detail: `${research.rules.length} research rules · ${result.measured_rules.length} measured rules · ${measuredCount} posts with metrics` });
console.log(`Learn: ${research.rules.length} research rules · ${result.measured_rules.length} measured rules · ${measuredCount} posts with metrics`);
if (measuredCount === 0) console.log("Learn: no metrics yet — nothing is posted until Henry approves the waiting batch.");
}

if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("pipeline/learn.mjs")) {
  run();
}
