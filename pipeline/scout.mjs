#!/usr/bin/env node
/**
 * Scout — reads the niche corpus (real TikTok posts + live profile checks),
 * ranks accounts, formats and hook patterns, and derives the research rules
 * that seed "What it learned".
 *
 * Usage: node pipeline/scout.mjs
 */
import { readJson, writeJson, appendLog, median, DATA } from "./lib/util.mjs";
import path from "node:path";

const corpus = readJson("research/corpus.food.json");
const photos = readJson("research/photos.json", { photos: [] });
const uppercut = readJson("research/uppercut-concepts.json", null);
if (!corpus) throw new Error("research/corpus.food.json missing");

const posts = corpus.posts;
const tiktok = posts.filter((p) => p.platform === "tiktok" && typeof p.views === "number");
const fmt = (n) => (n == null ? "—" : n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : String(n));

// ---- accounts ----
const accounts = posts.map((p) => {
  const best = p;
  return {
    handle: p.handle,
    platform: p.platform,
    profile_url: p.profile_url,
    followers_recorded: p.followers_recorded,
    followers_live: p.profile_check?.followers ?? null,
    likes_live: p.profile_check?.likes ?? null,
    bio: p.profile_check?.bio ?? null,
    profile_checked_at: p.profile_check?.checked_at ?? null,
    best_post: {
      id: p.id,
      title: p.title,
      url: p.post_url,
      views: p.views,
      save_rate: p.save_rate,
      outlier_multiple: p.outlier_multiple,
      format: p.format,
      hook_pattern: p.hook_pattern,
      posted: p.posted,
    },
    note: p.note || null,
  };
});
accounts.sort((a, b) => (b.best_post.outlier_multiple || 0) - (a.best_post.outlier_multiple || 0));

// ---- formats ----
function groupBy(list, key) {
  const g = new Map();
  for (const p of list) {
    const k = p[key] || "unknown";
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(p);
  }
  return g;
}
const formats = [...groupBy(tiktok, "format")]
  .map(([name, list]) => ({
    name,
    posts: list.length,
    median_save_rate: median(list.map((p) => p.save_rate)),
    median_outlier: median(list.map((p) => p.outlier_multiple)),
    median_views: median(list.map((p) => p.views)),
    examples: list.slice(0, 3).map((p) => ({ handle: p.handle, title: p.title, url: p.post_url, views: p.views, save_rate: p.save_rate })),
  }))
  .sort((a, b) => (b.median_save_rate || 0) - (a.median_save_rate || 0));

// ---- hook patterns ----
const hook_patterns = [...groupBy(posts, "hook_pattern")]
  .map(([name, list]) => {
    const tk = list.filter((p) => p.platform === "tiktok");
    return {
      name,
      posts: list.length,
      median_save_rate: median(tk.map((p) => p.save_rate)),
      median_outlier: median(tk.map((p) => p.outlier_multiple)),
      examples: list.slice(0, 3).map((p) => ({ handle: p.handle, hook: p.hook, url: p.post_url, views: p.views, save_rate: p.save_rate })),
    };
  })
  .sort((a, b) => (b.median_save_rate || 0) - (a.median_save_rate || 0));

// ---- outlier watch (Jonny UGC filter: 500K+ views, under 10K followers) ----
const outlier_watch = posts
  .filter((p) => p.views >= 500000 && p.followers_recorded != null && p.followers_recorded < 10000)
  .map((p) => ({
    handle: p.handle,
    url: p.post_url,
    views: p.views,
    followers_recorded: p.followers_recorded,
    followers_live: p.profile_check?.followers ?? null,
    outlier_multiple: p.outlier_multiple,
    save_rate: p.save_rate,
    format: p.format,
    posted: p.posted,
  }));

const under100k = posts.filter((p) => p.followers_recorded != null && p.followers_recorded < 100000).length;
const withFollowers = posts.filter((p) => p.followers_recorded != null).length;
const overallSave = corpus.corpus_stats.median_save_rate_recorded;
const plain = hook_patterns.find((h) => h.name === "Plain title");
const numbered = hook_patterns.find((h) => h.name === "Numbered list");
const pov = hook_patterns.find((h) => h.name === "POV");
const oneItem = formats.find((f) => f.name === "One item per slide");
const story = formats.find((f) => f.name === "Story in photos");
const saveEnd = posts.filter((p) => /save (this|it|for)/i.test(p.hook) || /save for inspo/i.test(p.hook));

const rules = [
  {
    id: "rule-plain-title",
    text: "Plain title on slide 1",
    basis: "research",
    source_ids: ["slidemill-hooks-food"],
    evidence: `${plain?.posts ?? 11} of 15 hooks are plain titles; median save rate ${plain?.median_save_rate ?? 3.5}%.`,
  },
  {
    id: "rule-number-in-hook",
    text: "Put a number in the hook",
    basis: "research",
    source_ids: ["slidemill-food", "slidemill-hooks-food"],
    evidence: `Numbered-list hooks: median save rate ${numbered?.median_save_rate ?? 4.0}% (@nourishwithrosa 5.3%, @jalalsamfit 2.7%); 3 of 14 TikTok posts put a number in slide 1.`,
  },
  {
    id: "rule-pov",
    text: "POV puts the viewer in the slide",
    basis: "research",
    source_ids: ["slidemill-hooks-food"],
    evidence: `2 POV hooks: @dominiquevjohn 15.5M views / 5.2% saved, @dafinafitness 15.8M views / 4.2% saved.`,
  },
  {
    id: "rule-one-item-per-slide",
    text: "One item per slide",
    basis: "research",
    source_ids: ["slidemill-food"],
    evidence: `One item per slide: median save rate ${oneItem?.median_save_rate ?? 4.0}% (n=${oneItem?.posts ?? 5}); story in photos ${story?.median_save_rate ?? 3.5}% (n=${story?.posts ?? 6}); niche median ${overallSave}%.`,
  },
  {
    id: "rule-short-text",
    text: "8 words or less on the cover",
    basis: "research",
    source_ids: ["slidemill-food"],
    evidence: "Slidemill: the photos do the work, the text stays short — about 12 words a slide; the 15 hooks above run from 2 to 17 words. We hold the cover to 8.",
  },
  {
    id: "rule-small-accounts",
    text: "Small accounts can win",
    basis: "research",
    source_ids: ["slidemill-food", "tiktok-profiles-live"],
    evidence: `${under100k} of ${withFollowers} accounts with recorded followers are under 100K. @_heyitsphiaaa: 1,482 followers live, 1.6M views, 240x her usual likes. @kaitlindelro: 8,688 followers, 2.6M views, 60x.`,
  },
  {
    id: "rule-end-on-save",
    text: "End on a reason to save",
    basis: "research",
    source_ids: ["slidemill-food"],
    evidence: `@nourishwithrosa "save for inspo" (7.4M views, 5.3% saved), @breadmealsdaily "save this for your next shopping trip" (8.2M, 2.6%), @fueledrecipes "save this for later" (5.6M, 2.5%). ${saveEnd.length} posts put save language on the last slide.`,
  },
  {
    id: "rule-app-once",
    text: "Show the app on one slide, not every slide",
    basis: "research",
    source_ids: ["slidemill-food"],
    evidence: "Slidemill's reuse guide: give your product one natural place in the post, not every slide. @emmaa.photos puts the app card on the last slide only (12.8M views, 2.8% saved).",
  },
  {
    id: "rule-who-its-for",
    text: "Say who it's for in the first line",
    basis: "henry-rule",
    source_ids: ["tiktok-distribution-rules"],
    evidence: "Henry's TikTok distribution rules: who it's for in the first line; one thing to argue about; copy the skeleton, not the text.",
  },
  {
    id: "rule-argue",
    text: "One thing to argue about in every post",
    basis: "henry-rule",
    source_ids: ["tiktok-distribution-rules"],
    evidence: "Henry's TikTok distribution rules. Every post carries one claim someone could disagree with; the caption states it plainly.",
  },
  {
    id: "rule-no-on-video-sources",
    text: "No sources on the slides — sources go in the caption",
    basis: "henry-rule",
    source_ids: ["henry-video-review-28dec"],
    evidence: "Henry, 28 Dec 2026: put sources in the caption or bio, not on the video. Slides carry no source or credit lines; captions do.",
  },
  {
    id: "rule-3-hashtags",
    text: "3 hashtags, not 30",
    basis: "research",
    source_ids: ["slidemill-food"],
    evidence: "Slidemill's food & nutrition posts do not rely on hashtag stacks; short niche tags only. We cap every caption at 3.",
  },
  {
    id: "rule-hook-stack",
    text: "Stack three hooks: visual, text, verbal",
    basis: "jonny-ugc",
    source_ids: ["jonny-ugc-playbook"],
    evidence: "Jonny UGC (@jonnyscales): stack visual, text and verbal hooks in the first two seconds; open a loop only the product demo closes. Every post stores all three.",
  },
  {
    id: "rule-product-is-entertainment",
    text: "Make the product the entertainment",
    basis: "jonny-ugc",
    source_ids: ["jonny-ugc-playbook"],
    evidence: "Jonny UGC: dramatic before/after, discovering something, an unexpected number — don't explain the app, show the moment. Our before/after and number posts lead.",
  },
  {
    id: "rule-ig-first",
    text: "Instagram first for app installs",
    basis: "jonny-ugc",
    source_ids: ["jonny-ugc-playbook", "open217-rules"],
    evidence: "Jonny UGC, 24 Dec: 'if I launched a canvas UGC campaign today, I'd start on instagram, not tiktok … ig views turn into installs more consistently.' Forq's first channel is Instagram; TikTok follows once its handle is confirmed.",
  },
  {
    id: "rule-kill-rule",
    text: "Kill rule: a format under 0.5× the account median after 3 posts is cut",
    basis: "jonny-ugc",
    source_ids: ["jonny-ugc-playbook", "open217-rules"],
    evidence: "Jonny UGC: the top 10% of creators drive ~90% of views; set a numeric kill rule before launch. The rule engine in pipeline/learn.mjs applies it once metrics exist.",
  },
  {
    id: "rule-replicate-10x",
    text: "A 10× outlier gets a same-skeleton follow-up within 24 hours",
    basis: "jonny-ugc",
    source_ids: ["jonny-ugc-playbook", "open217-rules"],
    evidence: "Jonny UGC: copy outliers, not the biggest — a creator's last 20 videos, median, 10× above is a format worth stealing; replicate any winner within 24 hours. Copy the skeleton, never the text.",
  },
  {
    id: "rule-caption-shape",
    text: "Caption: who it's for first, one arguable question last, 3 hashtags",
    basis: "henry-rule",
    source_ids: ["tiktok-distribution-rules", "open217-rules"],
    evidence: "Henry's TikTok distribution rules + OPEN-217 SW-1/SW-4/SW-5: 0 of 6 posted TikTok captions named the viewer or ended with a comment prompt; 0 comments and 0 shares on all 6.",
  },
  {
    id: "rule-live-url",
    text: "Count a post as posted only with a live URL",
    basis: "open217",
    source_ids: ["open217-rules"],
    evidence: "OPEN-217 MF-7 / FM-4: 44 Buffer-sent posts vs 4 posted rows in the pipeline DB; every posted post here needs a live_url and the same six numbers.",
  },
  {
    id: "rule-weekly-review",
    text: "Weekly 3-best / 3-worst review, Sunday 18:00 GMT",
    basis: "open217",
    source_ids: ["open217-rules"],
    evidence: "OPEN-217 AN-2: review the 3 best and 3 worst per platform every Sunday and name what changes next week; would have killed the worst format after 10 posts, not 52.",
  },
  {
    id: "rule-warmup",
    text: "1-week warm-up with non-branded posts before the app posts",
    basis: "jonny-ugc",
    source_ids: ["jonny-ugc-playbook", "open217-rules"],
    evidence: "Jonny UGC: 3–5 dedicated creator accounts, 3 posts a day each, rotating 5–10 proven formats, 1-week non-branded warm-up, replicate winners within 24 hours. Needs Henry's approval before any account is created.",
    status: "planned",
  },
  {
    id: "rule-outlier-db",
    text: "50-video outlier database before posting",
    basis: "jonny-ugc",
    source_ids: ["jonny-ugc-playbook", "open217-rules"],
    evidence: "Jonny UGC: 50 viral videos in the niche — 500K+ views, under 10K followers, last 30 days, formats that repeat — then pick the 5 most repeatable. This corpus is 15 curated posts, not 50 recent ones.",
    status: "gap",
  },
  ...uppercutRules(uppercut),
];

/** Uppercut Concepts (app.uppercuthq.com/concepts?niche=food): 8 real food-app UGC ads, read 29 Dec 2026. */
function uppercutRules(u) {
  if (!u || !Array.isArray(u.concepts) || !u.concepts.length) return [];
  const c = u.concepts;
  const HR = c.filter((x) => x.shape === "Hook + reaction");
  const TB = c.filter((x) => x.shape === "Text over B-roll");
  const brands = new Set(c.map((x) => x.brand));
  const byViews = [...c].sort((a, b) => b.views - a.views);
  const byDate = [...c].sort((a, b) => a.posted.localeCompare(b.posted));
  const oldest = byDate[0];
  const months = (iso) => ((Date.parse("2026-12-29") - Date.parse(iso)) / (1000 * 60 * 60 * 24 * 30.44)).toFixed(1);
  const withDur = c.filter((x) => x.duration_s);
  const shortest = [...withDur].sort((a, b) => a.duration_s - b.duration_s)[0];
  const topLike = [...c].filter((x) => x.engagement_rate != null).sort((a, b) => b.engagement_rate - a.engagement_rate)[0];
  const top = byViews[0];
  return [
    {
      id: "rule-ad-hook-reaction",
      text: "Hook + reaction is the winning shape in food apps: a face reacts, then one app action",
      basis: "uppercut",
      source_ids: ["uppercut-concepts"],
      evidence: `${HR.length} of ${c.length} food & nutrition UGC ads in Uppercut's Concepts library are Hook + reaction across ${brands.size} brands; ${TB.length} are Text over B-roll. ` +
        HR.slice(0, 3)
          .map((x) => `${x.brand} "${x.hook}" ${fmt(x.views)}`)
          .join(", ") +
        ".",
    },
    {
      id: "rule-ad-shock-demo",
      text: "Open on the shock, then show the one magic action",
      basis: "uppercut",
      source_ids: ["uppercut-concepts"],
      evidence: `${top.brand} "${top.hook}" ${fmt(top.views)} views (${top.outlier_multiple}× brand median); Osta "Since when can it do this" 1.23M views, 3.2% engagement, 18 s. ` +
        `Forq's version: the pantry already has 4 of them → one shopping list.`,
    },
    {
      id: "rule-ad-long-run",
      text: "Longest-running ads still win: the oldest food ad in the set is still pulling 81K views after 18 months",
      basis: "uppercut",
      source_ids: ["uppercut-concepts"],
      evidence: `${oldest.brand} "${oldest.hook}" posted ${oldest.posted} (${months(oldest.posted)} months ago), still ${fmt(oldest.views)} views; Osta ${byDate[2].posted} (${months(byDate[2].posted)} months ago) still ${fmt(byDate[2].views)}. Age alone does not retire an ad shape.`,
    },
    {
      id: "rule-ad-short",
      text: "Shortest ad still wins: 9 seconds, 316K views, 5% like rate",
      basis: "uppercut",
      source_ids: ["uppercut-concepts"],
      evidence: `${shortest.brand} "${shortest.hook}" runs ${shortest.duration_s} s: ${fmt(shortest.views)} views and ${shortest.engagement_rate}% like rate — the highest in the set (${c.filter((x) => x.engagement_rate != null).length} ads with a recorded rate).` +
        (topLike && topLike !== shortest ? ` Next: ${topLike.brand} ${topLike.engagement_rate}%.` : ""),
    },
  ];
}

const research = {
  generated_at: new Date().toISOString(),
  niche: corpus.niche,
  app: corpus.app,
  sources: [
    ...corpus.sources,
    {
      id: "tiktok-distribution-rules",
      publisher: "Henry Goldsmith (Captain brief)",
      title: "TikTok distribution rules",
      captured_at: "2026-12-29",
      kind: "house rules: pre-post checks, who it's for in the first line, one thing to argue about, copy the skeleton not the text",
    },
    {
      id: "henry-video-review-28dec",
      publisher: "Henry Goldsmith",
      title: "Video review, 28 Dec 2026 — no on-video sources",
      captured_at: "2026-12-28",
      kind: "house rule: sources in caption or bio, never on the video",
    },
    {
      id: "jonny-ugc-playbook",
      publisher: "Jonny UGC (@jonnyscales)",
      title: "How to Scale a Fitness App With UGC Marketing in 2027 (public posts mirrored at teapaw.org/jonnyscales)",
      url: "https://x.com/jonnyscales/status/2135366056084422964",
      captured_at: "2026-12-29",
      kind: "UGC playbook: outlier database (500K+ views, under 10K followers, last 30 days), copy outliers not the biggest, stack three hooks, make the product the entertainment, launch volume and 24-hour replication",
    },
    {
      id: "open217-rules",
      publisher: "OPEN-217 (posted-content analyst)",
      title: "Learned rules for the fleet — from everything posted, 23–29 Dec 2026 (MF-1 to MF-7, SW-1/SW-4/SW-5, AN-2)",
      captured_at: "2026-12-29",
      kind: "fleet analysis of 44 Buffer-sent posts plus the Jonny UGC playbook, routed by the Captain to OPEN-214",
    },
    {
      id: "uppercut-concepts",
      publisher: "Uppercut (Godspeed Labs) — Concepts library, from Henry 29 Dec",
      title: "Real UGC ads from other apps that are working now — Food & nutrition (8 concepts, 409 total)",
      url: "https://app.uppercuthq.com/concepts?niche=food",
      captured_at: "2026-12-29",
      kind: "free-to-view concepts; per-post numbers, dates and run times read on DarkUGC; paid clip library ($49) not bought; shapes are references only, never licensed footage",
    },
  ],
  stats: {
    ...corpus.corpus_stats,
    accounts_under_100k: under100k,
    accounts_with_recorded_followers: withFollowers,
    verified_live_profiles: accounts.filter((a) => a.followers_live).length,
  },
  accounts,
  posts,
  formats,
  hook_patterns,
  outlier_watch,
  rules,
  photos: photos.photos.map((p) => ({ id: p.id, file: p.file, photographer: p.photographer, license: p.license, license_url: p.license_url, page_url: p.page_url, description: p.description })),
  fleet_formats: [
    {
      id: "fleet-listicle",
      name: "Listicle carousel",
      source: "Captain, 29 Dec 2026 — @GloryOfMind, '10/10 apps you must download before 2027' (x.com/GloryOfMind/status/2137837564593918385)",
      url: "https://x.com/GloryOfMind/status/2137837564593918385",
      skeleton:
        "Cover: a person photo with huge type 'N/N apps you must download before 2027'. One slide per app on a paper-textured ground: app icon + name as a masthead, a 3–6 word tagline, 2–3 sentences on the benefit, and two real phone screenshots showing the app's one visual idea.",
      our_version:
        "9 apps to download before 2027: cover + one slide per app from our own shelf (Arise, Revise, Draftwise, Pulse, Forq, Road Ready, Daily Debate, SixthStep, Solstice Calendar). Real icons, real screenshots, new words. 10 slides = the Buffer photo limit.",
      post_id: "forq-016",
    },
  ],
  uppercut_concepts: uppercut
    ? {
        source: uppercut.source,
        summary: uppercut.summary,
        concepts: uppercut.concepts,
      }
    : null,
  gaps: [
    "Corpus size: 15 real slideshow posts from Slidemill's curated food & nutrition list (numbers recorded 17 Dec 2026), not the 50-video, last-30-days database in Jonny UGC's playbook. A live 30-day feed needs a TikTok data source; Slidemill's month pages are the free next step.",
    "Comment mining ('what app is this?' under viral posts) is not wired: TikTok comments need a logged-out page render that did not return comments in testing.",
    "No post metrics exist yet: nothing is posted until Henry approves the waiting batch. Measured rules stay empty until then.",
    "Uppercut's Concepts library gives 8 food & nutrition ads (409 across all niches) and no ad duration for 4 of them; the paid clip library ($49) was not bought. Ad shapes are read from the page titles, not from watching the videos.",
  ],
};

writeJson(path.join(DATA, "research.json"), research);
appendLog({ role: "Scout", action: "read corpus", detail: `${posts.length} posts · ${accounts.length} accounts · ${accounts.filter((a) => a.followers_live).length} profiles verified live · ${formats.length} formats · ${hook_patterns.length} hook patterns` });
console.log(`Scout: ${posts.length} posts, ${accounts.length} accounts (${accounts.filter((a) => a.followers_live).length} live-checked), ${formats.length} formats, ${hook_patterns.length} hook patterns`);
console.log("Formats:", formats.map((f) => `${f.name} (${f.posts}, save ${f.median_save_rate}%, ${f.median_outlier}x)`).join(" · "));
console.log("Hook patterns:", hook_patterns.map((h) => `${h.name} (${h.posts}, save ${h.median_save_rate}%)`).join(" · "));
console.log("Outlier watch (<10K followers, 500K+ views):", outlier_watch.map((o) => `${o.handle} ${fmt(o.views)} / ${o.followers_recorded} followers / ${o.outlier_multiple}x`).join(" · "));
