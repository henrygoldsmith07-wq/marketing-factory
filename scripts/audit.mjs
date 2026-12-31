#!/usr/bin/env node
/**
 * audit — the repo's one scripted check for the recurring miss classes
 * (Henry's software-factory rule, 31 Dec 2026). Run before a review or a PR:
 *   node scripts/audit.mjs        # PASS/FAIL per miss class, exits 1 on any fail
 */
import fs from 'node:fs';
import path from 'node:path';
import { readJson, ROOT, SITE, contrastRatio, luminance } from '../pipeline/lib/util.mjs';

const results = [];
const add = (id, name, ok, detail) => { results.push({ id, name, ok: !!ok, detail: detail || '' }); };

const posts = readJson('data/posts.json', []);
const state = readJson('data/state.json', {});
const learned = readJson('data/learned.json', { rules: [] });
const metrics = readJson('data/metrics.json', { posts: {} });
const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(SITE, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(SITE, 'styles.css'), 'utf8');

// 1. every view is mounted
{
  const views = [...new Set([...html.matchAll(/data-view="([a-z-]+)"/g)].map((m) => m[1]))];
  const missing = views.filter((v) => !html.includes('id="view-' + v + '"') || !new RegExp('function render' + v[0].toUpperCase() + v.slice(1) + '\\b').test(app));
  add('view_mounted', 'Every view has a DOM section and a render function', views.length > 0 && missing.length === 0, missing.length ? 'missing: ' + missing.join(', ') : views.join(', ') + ' mounted');
}

function tokensFor(selector) {
  const at = css.indexOf(selector);
  if (at < 0) return null;
  const open = css.indexOf('{', at);
  const close = css.indexOf('}', open);
  const out = {};
  for (const m of css.slice(open + 1, close).matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}
const light = tokensFor(':root');
const dark = tokensFor('[data-theme="dark"]');

// 2. dark theme is a dark palette, not a copy of the light one
{
  const need = ['bg', 'surface', 'ink', 'ink-2', 'ink-3'];
  const missing = need.filter((k) => !dark || !dark[k]);
  const darkEnough = dark && dark.bg && luminance(dark.bg) < 0.05;
  const differs = light && dark && light.bg !== dark.bg;
  add('dark_palette', 'Dark theme defines its own dark tokens', missing.length === 0 && darkEnough && differs, missing.length ? 'missing: ' + missing.join(', ') : 'dark bg ' + dark.bg);
}

// 3. contrast pairs (AA: 4.5 body, 3.0 muted/large)
for (const entry of [['light', light], ['dark', dark]]) {
  const label = entry[0]; const t = entry[1];
  if (!t) { add('contrast_' + label, 'Contrast pairs pass AA (' + label + ')', false, 'theme tokens not found'); continue; }
  const pairs = [['ink', 'bg', 4.5], ['ink', 'surface', 4.5], ['ink-2', 'surface', 4.5], ['ink-3', 'surface', 3], ['amber', 'bg', 3]];
  const bad = [];
  for (const [fg, bg, min] of pairs) {
    if (!t[fg] || !t[bg] || !/^#[0-9a-f]{3,8}$/i.test(t[fg]) || !/^#[0-9a-f]{3,8}$/i.test(t[bg])) continue;
    const ratio = contrastRatio(t[fg], t[bg]);
    if (ratio < min) bad.push(fg + ' on ' + bg + ' ' + ratio.toFixed(1) + ' < ' + min);
  }
  add('contrast_' + label, 'Contrast pairs pass AA (' + label + ')', bad.length === 0, bad.length ? bad.join('; ') : pairs.length + ' pairs ok');
}

// 4. every waiting post passed all 12 checks
{
  const waiting = posts.filter((p) => p.status === 'waiting');
  const bad = waiting.filter((p) => p.check_status !== 'passed' || (p.checks || []).length !== 12 || (p.checks || []).some((c) => !c.pass));
  add('waiting_checked', 'Every waiting post passed all 12 checks', waiting.length > 0 && bad.length === 0, bad.length ? bad.map((p) => p.id).join(', ') : waiting.length + ' waiting posts');
}

// 5. every slide file exists and the count matches the plan
{
  const bad = [];
  for (const p of posts.filter((x) => x.status === 'waiting')) {
    if (p.slides_built !== p.slides_planned) bad.push(p.id + ' ' + p.slides_built + '/' + p.slides_planned);
    for (const s of p.slides || []) if (!fs.existsSync(path.join(ROOT, 'site', s.file))) bad.push(p.id + ' missing ' + s.file);
  }
  add('slides_exist', 'Slide files exist and match the plan', bad.length === 0, bad.length ? bad.join('; ') : 'all waiting slides on disk');
}

// 6. posted = live_url; metrics rows have a live_url and numeric views
{
  const bad = [];
  for (const p of posts.filter((x) => x.status === 'posted')) if (!p.live_url) bad.push(p.id + ' posted without live_url');
  for (const m of Object.values(metrics.posts || {})) {
    if (!m.live_url) bad.push(m.post_id + ' metrics without live_url');
    if (typeof m.views !== 'number') bad.push(m.post_id + ' metrics without numeric views');
  }
  const unpostedLive = posts.filter((x) => x.status !== 'posted' && x.live_url).length;
  if (unpostedLive) bad.push(unpostedLive + ' posts have a live_url but are not posted');
  add('posted_needs_live_url', 'A post is posted only with a live URL', bad.length === 0, bad.length ? bad.join('; ') : posts.filter((x) => x.status === 'posted').length + ' posted');
}

// 7. state.json matches the posts; site/data.js is rebuilt
{
  const computed = {
    posts: posts.length,
    waiting: posts.filter((p) => p.status === 'waiting').length,
    posted: posts.filter((p) => p.status === 'posted').length,
    slides_built: posts.reduce((n, p) => n + (p.slides_built || 0), 0),
    checks_passed: posts.filter((p) => p.check_status === 'passed').length,
  };
  const drift = Object.entries(computed).filter((kv) => state[kv[0]] !== kv[1]).map((kv) => kv[0] + ' state=' + state[kv[0]] + ' computed=' + kv[1]);
  add('state_matches', 'state.json matches the post data', drift.length === 0, drift.length ? drift.join('; ') : 'consistent');
  let fresh = false;
  try {
    const js = fs.readFileSync(path.join(ROOT, 'site', 'data.js'), 'utf8');
    fresh = js.includes('"generated_at":"' + state.generated_at + '"');
  } catch (e) {}
  add('site_fresh', 'site/data.js was built from the current data', fresh, fresh ? state.generated_at : 'generated_at mismatch — run build-site');
}

// 8. nothing source-like on a slide
{
  const bad = [];
  for (const p of posts) for (const s of p.slides || []) {
    const text = (s.headline || '') + ' ' + (s.sub || '');
    if (/https?:\/\/|Source[s]?:|©|CC BY/i.test(text)) bad.push(p.id + ' slide ' + s.n);
  }
  add('no_sources_on_slides', 'No source or credit text on a slide', bad.length === 0, bad.length ? bad.join('; ') : 'clean');
}

// 9. caption shape on every waiting post
{
  const bad = [];
  for (const p of posts.filter((x) => x.status === 'waiting')) {
    const c = p.caption;
    if (!c) { bad.push(p.id + ' no caption'); continue; }
    if (c.hashtags.length !== 3) bad.push(p.id + ' ' + c.hashtags.length + ' hashtags');
    if (!c.text.trimEnd().endsWith(c.hashtags.join(' '))) bad.push(p.id + ' hashtags not last');
    if (!c.text.includes('?')) bad.push(p.id + ' no question');
    if (!/Source[s]?:/.test(c.text)) bad.push(p.id + ' no source line');
    if (!c.text.includes(c.send_to)) bad.push(p.id + ' no send line');
    if (c.text.length > 560) bad.push(p.id + ' caption ' + c.text.length + ' chars');
  }
  add('caption_shape', 'Every waiting caption has the shape', bad.length === 0, bad.length ? bad.join('; ') : '3 hashtags, question, send line, source line');
}

// 10. the rule base still has its roots
{
  const rules = learned.rules || [];
  const bases = new Set(rules.map((r) => r.basis));
  const need = ['research', 'henry-rule', 'jonny-ugc', 'open217', 'uppercut'];
  const missing = need.filter((b) => !bases.has(b));
  add('rules_base', 'Rule base keeps every research basis', rules.length >= 26 && missing.length === 0, missing.length ? 'missing basis: ' + missing.join(', ') : rules.length + ' rules');
}

// 11. end-card CTA names only what exists (fleet rule 31 Dec 2026)
{
  const APPROVED = 'Sources in the caption · full list linked in bio';
  const bad = [];
  for (const p of posts) {
    for (const s of p.slides || []) {
      const texts = ((s.metrics && s.metrics.texts) || []).map((t) => t.text || '');
      if (s.type === 'end' && !texts.some((t) => t === APPROVED)) bad.push(p.id + ' end card missing the approved CTA');
      for (const t of texts) {
        if (/evidence file/i.test(t)) bad.push(p.id + ' names an evidence file');
        if (/link in bio/i.test(t) && !/caption/i.test(t)) bad.push(p.id + ' link-in-bio without the caption');
      }
    }
  }
  add('end_cta', 'End cards name only what exists (approved CTA)', bad.length === 0, bad.length ? bad.slice(0, 4).join('; ') : 'approved CTA on every end card');
}

let failed = 0;
for (const r of results) { console.log((r.ok ? 'PASS' : 'FAIL') + '  ' + r.name + (r.detail ? ' — ' + r.detail : '')); if (!r.ok) failed++; }
console.log('\nAudit: ' + (results.length - failed) + '/' + results.length + ' pass');
if (failed) process.exit(1);