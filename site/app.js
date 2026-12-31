/* Marketing factory dashboard — vanilla JS, reads window.MF from data.js. */
(function () {
  "use strict";
  const MF = window.MF;
  if (!MF) return;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const esc = (s) =>
    String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const fmt = (n) => (n == null ? "—" : Number(n).toLocaleString("en-GB"));
  const fmtCompact = (n) => {
    if (n == null) return "—";
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
    return String(n);
  };

  const ICONS = {
    scout: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/><path d="M11 8v6M8 11h6"/>',
    planner: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    hooks: '<path d="M4 12h6a4 4 0 0 0 4-4V4"/><circle cx="18" cy="12" r="3"/><path d="M4 6h3M4 18h6"/>',
    slides: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5-9 9"/>',
    checker: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
    captions: '<path d="M4 7h16M4 12h10M4 17h13"/>',
    poster: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4Z"/>',
    learner: '<path d="M4 19V5M4 19h16"/><path d="m7 15 4-5 3 3 5-7"/>',
  };
  const icon = (name) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;
  const tick = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4.5 4.5L19 7"/></svg>';

  const app = MF.app;
  const posts = MF.posts || [];
  const research = MF.research;
  const learned = MF.learned;
  const calendar = MF.calendar;

  const state = {
    view: "board",
    search: "",
    theme: localStorage.getItem("mf-theme") || "light",
    drawer: null,
    popover: false,
  };

  const byId = new Map(posts.map((p) => [p.id, p]));
  const byStatus = (s) => posts.filter((p) => p.status === s);
  const counts = {
    found: byStatus("found").length,
    writing: byStatus("writing").length,
    making: byStatus("making").length,
    waiting: byStatus("waiting").length,
    posted: byStatus("posted").length,
  };
  const made = counts.waiting + counts.posted;
  const timeOf = (iso) => {
    const d = new Date(iso);
    return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  };
  const dateOf = (iso) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
  const statusLabel = { found: "Found", writing: "Writing", making: "Making", waiting: "Waiting for you", posted: "Posted" };
  const formatLabel = { slideshow: "slideshow", meme: "meme", reaction: "reaction", before_after: "before / after", story: "story", listicle: "listicle" };
  const matches = (text) => !state.search || String(text || "").toLowerCase().includes(state.search.toLowerCase());
  const postMatches = (p) => {
    if (!state.search) return true;
    const hay = [p.idea, p.hook?.chosen, p.caption?.text, p.claim, p.format, p.audience, p.skeleton?.handle].join(" ").toLowerCase();
    return hay.includes(state.search.toLowerCase());
  };
  const thumb = (slide, cls) =>
    `<span class="thumb ${cls || ""}"><img src="${esc(slide.file)}" alt="" loading="lazy"></span>`;
  const sentBackCount = (p) => (p.history || []).filter((h) => h.role === "Checker" && /sent it back/.test(h.action)).length;

  /* ---------------- top bar ---------------- */
  function renderTop() {
    $("#topstats").innerHTML =
      `<span>made <b>${made}</b></span><span>posted <b>${counts.posted}</b></span><span class="waiting"><span class="wait-dot"></span><b>${counts.waiting}</b> waiting</span>`;
    const btn = $("#theme-toggle");
    btn.innerHTML =
      state.theme === "dark"
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';
    btn.setAttribute("aria-label", state.theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
  }

  function setView(view) {
    state.view = view;
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("is-active", t.dataset.view === view));
    ["board", "overview", "research", "studio", "calendar"].forEach((v) => {
      $("#view-" + v).hidden = v !== view;
    });
    render();
    window.scrollTo({ top: 0 });
  }

  /* ---------------- board ---------------- */
  function ruleRows(limit) {
    const rules = (learned?.rules || []).filter((r) => r.basis !== "henry-rule" || true);
    const active = rules.filter((r) => r.status === "active");
    const rest = rules.filter((r) => r.status !== "active");
    return [...active, ...rest].slice(0, limit || 5);
  }
  function renderRail() {
    const rules = ruleRows(5);
    const ruleHtml = rules
      .map(
        (r) =>
          `<div class="rule-row ${r.status === "gap" ? "is-gap" : r.status === "planned" ? "is-planned" : ""}"><span class="dot"></span><span>${esc(r.text)}<span class="rule-basis">${esc(r.basis)}</span></span></div>`
      )
      .join("");
    const totalSlides = posts.reduce((n, p) => n + (p.slides_built || 0), 0);
    const hookPosts = posts.filter((p) => p.hook && p.hook.written > 0).length;
    const picked = posts.filter((p) => p.hook?.chosen).length;
    const passed = posts.filter((p) => p.check_status === "passed").length;
    const sentBack = posts.filter((p) => sentBackCount(p) > 0).length;
    const caps = posts.filter((p) => p.caption).length;
    const roles = [
      ["scout", "Scout", `${research.posts.length} posts · ${research.accounts.length} accounts`],
      ["planner", "Planner", `${calendar.filled} of ${calendar.filled + calendar.open} slots`],
      ["hooks", "Hooks", `${hookPosts} posts · ${picked} picks`],
      ["slides", "Slides", `${totalSlides} slides built`],
      ["checker", "Checker", `${passed} passed${sentBack ? ` · ${sentBack} sent back` : ""}`],
      ["captions", "Captions", `${caps} captions · 3 tags`],
      ["poster", "Poster", `${counts.waiting} waiting for your yes`],
      ["learner", "Learner", `${(learned?.measured?.measured_rules || []).length} measured · ${(learned?.rules || []).length} research`],
    ];
    return `
      <aside class="rail">
        <div class="panel">
          <h3>What it learned</h3>
          ${ruleHtml}
          <div style="padding-top:8px"><button class="link" type="button" data-goto="research" style="background:none;border:none;padding:0;font-size:12px">All ${(learned?.rules || []).length} rules →</button></div>
        </div>
        ${(() => {
          const uc = research.uppercut_concepts;
          if (!uc || !uc.concepts?.length) return "";
          const counts = {};
          uc.concepts.forEach((c) => {
            counts[c.shape] = (counts[c.shape] || 0) + 1;
          });
          const rows = Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .map(
              ([shape, n]) =>
                `<div class="rule-row"><span class="dot"></span><span>${esc(shape)}<span class="rule-basis">${n} of ${uc.concepts.length} ads</span></span></div>`
            )
            .join("");
          const top = [...uc.concepts].sort((a, b) => b.views - a.views)[0];
          return `<div class="panel">
          <h3>Ad shapes that work</h3>
          ${rows}
          <div class="rule-row"><span class="dot"></span><span>Top: ${esc(top.brand)} — “${esc(top.hook)}”<span class="rule-basis">${fmtCompact(top.views)} views</span></span></div>
          <div style="padding-top:8px"><button class="link" type="button" data-goto="research" style="background:none;border:none;padding:0;font-size:12px">Uppercut concepts →</button></div>
        </div>`;
        })()}
        <div class="panel">
          <h3>Agent roles</h3>
          ${roles.map(([ic, name, stat]) => `<div class="role">${icon(ic)}<span class="role-name">${esc(name)}</span><span class="role-stat">${esc(stat)}</span></div>`).join("")}
        </div>
      </aside>`;
  }

  function cardFound(p) {
    return `<button class="card" type="button" data-post="${p.id}">
      <div class="card-title">${esc(p.idea)}</div>
      <div class="card-meta"><span>${esc(formatLabel[p.format] || p.format)} · idea</span><span>found</span></div>
      <div class="card-skel">skeleton: ${esc(p.skeleton.handle)}${p.skeleton.outlier_multiple ? ` · ${p.skeleton.outlier_multiple}× outlier` : ""}</div>
    </button>`;
  }
  function cardWriting(p) {
    const w = p.hook?.written || 0;
    const t = p.hook?.total || 12;
    const sample = (p.hook?.candidates || []).slice(-2).map((c) => `<div class="card-hook">${esc(c.text)}</div>`).join("");
    return `<button class="card" type="button" data-post="${p.id}">
      <div class="card-title">${esc(p.idea)}</div>
      <div class="card-meta"><span>hook ${w} of ${t}</span><span>${esc(formatLabel[p.format] || p.format)}</span></div>
      <div class="bar"><i style="width:${Math.round((w / t) * 100)}%"></i></div>
      <div class="card-hooks">${sample}</div>
    </button>`;
  }
  function cardMaking(p) {
    const built = p.slides || [];
    const slots = Math.min(p.slides_planned || 0, 6);
    let thumbs = "";
    for (let i = 0; i < slots; i++) thumbs += built[i] ? thumb(built[i]) : '<span class="thumb is-empty"></span>';
    return `<button class="card" type="button" data-post="${p.id}">
      <div class="thumbs">${thumbs}</div>
      <div class="card-title" style="margin-top:7px">${esc(p.idea)}</div>
      <div class="card-meta"><span>slide ${built.length} of ${p.slides_planned}</span><span>${esc(formatLabel[p.format] || p.format)}</span></div>
      <div class="bar"><i style="width:${Math.round((built.length / (p.slides_planned || 1)) * 100)}%"></i></div>
    </button>`;
  }
  function cardWaiting(p) {
    const built = (p.slides || []).slice(0, 3);
    const back = sentBackCount(p) > 0;
    return `<button class="card" type="button" data-post="${p.id}">
      <div class="thumbs">${built.map((s) => thumb(s)).join("")}</div>
      <div class="card-title" style="margin-top:7px">${esc(p.hook?.chosen || p.idea)}</div>
      <div class="card-meta"><span>${timeOf(p.slot.iso)} · ${esc(formatLabel[p.format] || p.format)}</span>${back ? '<span class="back">fixed after send-back</span>' : ""}</div>
      <div class="card-yes">waiting for your yes</div>
    </button>`;
  }

  function renderBoard() {
    const cols = [
      ["found", "Found", cardFound],
      ["writing", "Writing", cardWriting],
      ["making", "Making", cardMaking],
      ["waiting", "Waiting for you", cardWaiting],
    ];
    const colHtml = cols
      .map(([key, label, fn]) => {
        const list = byStatus(key).filter(postMatches);
        return `<div class="col" data-col="${key}">
          <div class="col-head"><h2>${label}</h2><span>${list.length}</span></div>
          <div class="col-cards">${list.map(fn).join("") || `<div class="col-empty">${state.search ? "No matches." : "Empty."}</div>`}</div>
        </div>`;
      })
      .join("");
    const postedList = byStatus("posted").filter(postMatches);
    const postedCol = `<div class="col" data-col="posted">
      <div class="col-head"><h2>Posted</h2><span>${postedList.length}</span></div>
      <div class="col-cards">${postedList.length ? postedList.map(cardWaiting).join("") : `<div class="col-empty">Nothing posted yet. Every post waits for Henry's yes.</div>`}</div>
    </div>`;

    const lastSlidesPost = [...posts].filter((p) => p.slides?.length).sort((a, b) => {
      const ta = Math.max(...a.history.filter((h) => h.role === "Slides").map((h) => +new Date(h.at)), 0);
      const tb = Math.max(...b.history.filter((h) => h.role === "Slides").map((h) => +new Date(h.at)), 0);
      return tb - ta;
    })[0];
    const lastSlide = lastSlidesPost ? lastSlidesPost.slides.find((s) => s.type === "app") || lastSlidesPost.slides[0] : null;
    const checkPost = posts.find((p) => sentBackCount(p) > 0) || posts.find((p) => p.check_status === "passed");
    const queue = (MF.queue?.waiting || []).slice(0, 3);
    const lastByRole = ["Planner", "Hooks", "Slides", "Checker", "Captions", "Poster", "Learner"].map((role) => [...(MF.runLog || [])].reverse().find((l) => l.role === role)).filter(Boolean).sort((a, b) => +new Date(a.at) - +new Date(b.at));

    const strip = `
      <div class="strip">
        <div class="strip-head"><span class="section-title">Studio</span><button class="link" type="button" data-goto="studio" style="background:none;border:none;padding:0;font-size:12.5px">Open all agent windows →</button></div>
        <div class="strip-grid">
          <div class="win">
            <div class="win-bar"><span class="win-dots"><i></i><i></i><i></i></span><span class="win-title">Planner</span><span class="win-tag">terminal</span></div>
            <div class="win-body term">${lastByRole.map((l) => `<div><b>${esc(l.role)}</b> ${esc(l.action)} — ${esc(l.detail)}</div>`).join("") || "<div>No runs yet.</div>"}</div>
          </div>
          <div class="win">
            <div class="win-bar"><span class="win-dots"><i></i><i></i><i></i></span><span class="win-title">Slides</span><span class="win-tag">${lastSlidesPost ? esc(lastSlidesPost.id + " · slide " + lastSlide.n + " of " + lastSlidesPost.slides_planned) : ""}</span></div>
            <div class="win-body">${
              lastSlide
                ? `<div class="win-slide">${thumb(lastSlide)}<div><div style="font-weight:600;color:var(--ink);line-height:1.3">${esc(lastSlide.headline)}</div><div class="metric-list">${(lastSlide.metrics?.texts || [])
                    .slice(0, 3)
                    .map((t) => `<span><b>${esc(t.role)}</b> ${t.fontSize}px · ${t.w}×${t.h} · y${t.y}</span>`)
                    .join("")}</div></div></div>`
                : '<div class="empty">No slides yet.</div>'
            }</div>
          </div>
          <div class="win">
            <div class="win-bar"><span class="win-dots"><i></i><i></i><i></i></span><span class="win-title">Checker</span><span class="win-tag">${checkPost ? esc(checkPost.id) : ""}</span></div>
            <div class="win-body">${
              checkPost
                ? `<div class="check-row"><span class="tick">${tick}</span><span><span class="check-label">${esc(checkPost.checks.filter((c) => c.pass).length)} of ${checkPost.checks.length} checks passed</span><span class="check-detail">${sentBackCount(checkPost) ? esc((checkPost.history.find((h) => /sent it back/.test(h.action)) || {}).detail || "").slice(0, 90) : "no failures"}</span></span></div>
                   ${checkPost.checks.slice(0, 4).map((c) => `<div class="check-row ${c.pass ? "" : "is-fail"}"><span class="tick">${c.pass ? tick : "!"}</span><span><span class="check-label">${esc(c.label)}</span></span></div>`).join("")}`
                : '<div class="empty">No checks yet.</div>'
            }</div>
          </div>
          <div class="win">
            <div class="win-bar"><span class="win-dots"><i></i><i></i><i></i></span><span class="win-title">Poster</span><span class="win-tag">waiting for your yes</span></div>
            <div class="win-body">${
              queue.length
                ? queue.map((q) => `<div class="queue-row" style="grid-template-columns:1fr auto"><span><span class="q-title">${esc(q.post_id)} · ${esc(formatLabel[q.format] || q.format)}</span><span class="q-meta">${esc(q.due_at_london)}</span></span><span class="q-state">waiting</span></div>`).join("") + `<div class="small muted" style="margin-top:6px">${counts.waiting} waiting · ${counts.posted} posted · nothing goes out without Henry's yes</div>`
                : '<div class="empty">Nothing waiting.</div>'
            }</div>
          </div>
        </div>
      </div>`;

    $("#view-board").innerHTML = `
      <div class="board-wrap">
        ${renderRail()}
        <div class="stack">
          <div class="factory">
            <div class="factory-head">
              <div>
                <div class="factory-title"><h1>${esc(app.name)}</h1><span class="goal">${esc(app.factory.goal)}</span></div>
                <div class="factory-meta">${esc(app.category)} · live at ${esc(app.url.replace(/^https?:\/\//, ""))} · started ${esc(app.factory.started_at)} · ${posts.length} in the first batch</div>
              </div>
              <div class="factory-status"><span class="yes">${counts.waiting} waiting for your yes</span><br>${counts.posted} posted · ${counts.making + counts.writing + counts.found} in progress</div>
            </div>
            <div class="cols">${colHtml}${postedCol}</div>
          </div>
          ${strip}
        </div>
      </div>`;
  }

  /* ---------------- overview ---------------- */
  function renderOverview() {
    const active = MF.apps.filter((l) => l.active);
    const rest = MF.apps.filter((l) => !l.active);
    const thumbs = (byStatus("waiting")[0]?.slides || []).slice(0, 4).map((s) => thumb(s)).join("");
    const card = (l) => {
      if (l.active) {
        return `<button class="line-card is-active" type="button" data-goto="board">
          <span class="line-cat">${esc(l.category)} · line 1</span>
          <h3>${esc(l.name)}</h3>
          <span class="line-tag">${esc(l.tagline)}</span>
          <span class="line-stats"><span><b>${posts.length}</b> posts</span><span><b>${counts.waiting}</b> waiting</span><span><b>${counts.posted}</b> posted</span></span>
          <span class="line-thumbs">${thumbs}</span>
          <span class="line-foot"><span>3 posts a day, every day</span><span class="link">Open board →</span></span>
        </button>`;
      }
      return `<a class="line-card" href="${esc(l.url)}" target="_blank" rel="noopener">
        <span class="line-cat">${esc(l.category)}</span>
        <h3>${esc(l.name)}</h3>
        <span class="line-tag">${esc(l.tagline)}</span>
        <span class="line-foot"><span>Live · not started</span><span class="link">Visit site ↗</span></span>
      </a>`;
    };
    $("#view-overview").innerHTML = `
      <div class="section-head"><div><div class="section-title">${MF.apps.length} live apps · ${active.length} line running</div><div class="section-sub">One factory per app. ${esc(app.name)} is line 1; the rest are live and wait for a line.</div></div></div>
      <div class="lines">${active.map(card).join("")}${rest.map(card).join("")}</div>`;
  }

  /* ---------------- research ---------------- */
  function uppercutPanel(r) {
    const uc = r.uppercut_concepts;
    if (!uc || !uc.concepts?.length) return "";
    const counts = {};
    uc.concepts.forEach((c) => {
      counts[c.shape] = (counts[c.shape] || 0) + 1;
    });
    const max = Math.max(1, ...Object.values(counts));
    const bars = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(
        ([shape, n]) => `<div class="bar-row">
          <span class="bar-name">${esc(shape)}</span>
          <span class="bar-track"><span class="bar-fill" style="width:${Math.round((n / max) * 100)}%"></span></span>
          <span class="bar-val">${n} of ${uc.concepts.length} ads</span>
        </div>`
      )
      .join("");
    const rows = uc.concepts
      .map(
        (c) => `<div class="pattern-row">
          <div class="pattern-head"><b>${esc(c.brand)} — ${esc(c.hook)}</b><span class="muted num">${fmtCompact(c.views)} views · ${esc(c.shape)}</span></div>
          <div class="pattern-ex">${esc(c.description)} <span class="muted">${esc(c.posted)}${c.duration_s ? ` · ${c.duration_s} s` : ""}${c.outlier_multiple ? ` · ${c.outlier_multiple}× brand median` : ""}${c.engagement_rate != null ? ` · ${c.engagement_rate}% engagement` : ""} · <a class="link" href="${esc(c.original)}" target="_blank" rel="noopener">open post ↗</a></span></div>
        </div>`
      )
      .join("");
    const s = uc.source;
    return `<div class="panel" style="padding:14px;margin-top:14px">
        <div class="section-head" style="margin-top:0"><span class="section-title">UGC ad shapes · Uppercut concepts</span><span class="section-sub">${uc.concepts.length} food & nutrition ads · ${uc.summary.total_in_library} in the library · read 29 Dec 2026</span></div>
        <div class="bars">${bars}</div>
        <div class="rule-list">${rows}</div>
        <div class="pattern-ex muted" style="margin-top:8px">${esc(s.what_it_is)} <b>Vetting:</b> ${esc(s.vetting.verdict)} — ${esc(s.vetting.free)} <b>Age:</b> ${esc(s.vetting.age)} <b>Licence:</b> ${esc(s.vetting.licence)} <a class="link" href="${esc(s.url)}" target="_blank" rel="noopener">open concepts ↗</a></div>
      </div>`;
  }

  function renderResearch() {
    const r = research;
    const st = r.stats;
    const maxSave = Math.max(...r.formats.map((f) => f.median_save_rate || 0), 1);
    const accounts = r.accounts.filter((a) => matches(a.handle + " " + (a.best_post?.title || "") + " " + (a.best_post?.format || "") + " " + (a.best_post?.hook_pattern || "")));
    const fmtRows = r.formats
      .map(
        (f) => `<div class="bar-row">
          <span class="bar-name">${esc(f.name)}</span>
          <span class="bar-track"><span class="bar-fill" style="width:${Math.round(((f.median_save_rate || 0) / maxSave) * 100)}%"></span></span>
          <span class="bar-val">${f.median_save_rate}% saved · ${f.median_outlier}× · ${f.posts} posts</span>
        </div>`
      )
      .join("");
    const patRows = r.hook_patterns
      .map(
        (h) => `<div class="pattern-row">
          <div class="pattern-head"><b>${esc(h.name)}</b><span class="muted num">${h.posts} posts · ${h.median_save_rate}% saved · ${h.median_outlier}× outlier</span></div>
          <div class="pattern-ex">${h.examples.map((e) => `“${esc(e.hook)}” — ${esc(e.handle)}${e.views ? `, ${fmtCompact(e.views)} views` : ""}`).join("<br>")}</div>
        </div>`
      )
      .join("");
    const accRows = accounts
      .map((a) => {
        const b = a.best_post || {};
        return `<tr class="is-link" data-href="${esc(b.url || a.profile_url)}" tabindex="0">
          <td><span class="t-handle">${esc(a.handle)}</span><span class="t-sub">${esc(a.platform)}${a.profile_checked_at ? " · checked live 29 Dec" : ""}</span></td>
          <td class="t-num">${esc(a.followers_live || "—")}<span class="t-sub">now</span></td>
          <td class="t-num">${a.followers_recorded ? fmtCompact(a.followers_recorded) : "—"}<span class="t-sub">17 Dec</span></td>
          <td>${esc(b.title || "")}<span class="t-sub">${esc(b.format || "")}${b.hook_pattern ? " · " + esc(b.hook_pattern) : ""}</span></td>
          <td class="t-num">${b.views ? fmtCompact(b.views) : "—"}<span class="t-sub">views</span></td>
          <td class="t-num">${b.save_rate != null ? b.save_rate + "%" : "—"}<span class="t-sub">saved</span></td>
          <td class="t-num">${b.outlier_multiple ? b.outlier_multiple + "×" : "—"}<span class="t-sub">outlier</span></td>
        </tr>`;
      })
      .join("");
    const rules = (learned?.rules || [])
      .map(
        (x) => `<div class="rule-item">
          <div class="rule-text">${esc(x.text)}<span class="rule-tag ${x.status === "gap" ? "is-gap" : ""}">${esc(x.status === "active" || !x.status ? x.basis : x.status + " · " + x.basis)}</span></div>
          <div class="rule-ev">${esc(x.evidence)}</div>
        </div>`
      )
      .join("");
    const sources = r.sources
      .map((s) => `<div class="src-list"><span><b>${esc(s.publisher)}</b> — ${esc(s.title)}${s.url ? ` · <a href="${esc(s.url)}" target="_blank" rel="noopener">source ↗</a>` : ""} <span class="muted">(${esc(s.captured_at)})</span></span></div>`)
      .join("");
    $("#view-research").innerHTML = `
      <div class="section-head"><div><div class="section-title">Research · ${esc(r.niche)}</div><div class="section-sub">${r.posts.length} real posts · ${r.accounts.length} accounts (${st.verified_live_profiles} TikTok profiles checked live 29 Dec 2026) · post numbers recorded 17 Dec 2026 by Slidemill</div></div></div>
      <div class="tiles">
        <div class="tile"><div class="tile-num">${st.tiktok_posts}</div><div class="tile-label">TikTok slideshows read${st.instagram_posts ? ` + ${st.instagram_posts} Instagram` : ""}</div></div>
        <div class="tile"><div class="tile-num">${st.median_save_rate_recorded}%</div><div class="tile-label">median save rate in the niche</div></div>
        <div class="tile"><div class="tile-num">${st.median_slides_recorded}</div><div class="tile-label">median slides per post</div></div>
        <div class="tile"><div class="tile-num">${st.accounts_under_100k}/${st.accounts_with_recorded_followers}</div><div class="tile-label">accounts under 100K followers</div></div>
        <div class="tile"><div class="tile-num">${r.outlier_watch.length}</div><div class="tile-label">outliers: under 10K followers, 500K+ views</div></div>
      </div>

      <div class="research-grid" style="margin-top:14px">
        <div class="panel" style="padding:14px">
          <div class="section-head" style="margin-top:0"><span class="section-title">Formats ranked</span><span class="section-sub">median save rate</span></div>
          <div class="bars">${fmtRows}</div>
          <div class="section-head"><span class="section-title">Hook patterns</span><span class="section-sub">${r.hook_patterns.reduce((n, h) => n + h.posts, 0)} hooks</span></div>
          ${patRows}
        </div>
        <div class="panel" style="padding:14px">
          <div class="section-head" style="margin-top:0"><span class="section-title">Outlier watch</span><span class="section-sub">under 10K followers · 500K+ views</span></div>
          ${r.outlier_watch
            .map(
              (o) => `<div class="pattern-row"><div class="pattern-head"><b>${esc(o.handle)}</b><span class="muted num">${fmtCompact(o.views)} views · ${o.outlier_multiple}× · ${o.save_rate}% saved</span></div>
              <div class="pattern-ex">${fmt(o.followers_recorded)} followers on 17 Dec · ${esc(o.format)} · <a class="link" href="${esc(o.url)}" target="_blank" rel="noopener">open post ↗</a></div></div>`
            )
            .join("") || '<div class="empty">No accounts match the filter yet.</div>'}
          <div class="section-head"><span class="section-title">Gaps</span></div>
          <ul class="gaps">${r.gaps.map((g) => `<li>${esc(g)}</li>`).join("")}</ul>
        </div>
      </div>

      ${(r.fleet_formats || [])
        .map(
          (f) => `<div class="panel" style="padding:14px;margin-top:14px">
        <div class="section-head" style="margin-top:0"><span class="section-title">Fleet formats</span><span class="section-sub">skeleton from our own fleet · ${esc(f.id)}</span></div>
        <div class="pattern-row"><div class="pattern-head"><b>${esc(f.name)}</b><span class="muted num">${esc(f.post_id || "")}</span></div>
        <div class="pattern-ex"><b>Skeleton:</b> ${esc(f.skeleton)}</div>
        <div class="pattern-ex"><b>Our version:</b> ${esc(f.our_version)}</div>
        <div class="pattern-ex muted">${esc(f.source)}${f.url ? ` · <a class="link" href="${esc(f.url)}" target="_blank" rel="noopener">open post ↗</a>` : ""}</div></div>
      </div>`
        )
        .join("")}

      ${uppercutPanel(r)}

      <div class="panel" style="padding:14px;margin-top:14px">
        <div class="section-head" style="margin-top:0"><span class="section-title">Accounts</span><span class="section-sub">${accounts.length} of ${r.accounts.length} · click a row for the post</span></div>
        <div style="overflow-x:auto">
        <table class="table">
          <thead><tr><th>Account</th><th>Followers now</th><th>17 Dec</th><th>Best post</th><th>Views</th><th>Saved</th><th>Outlier</th></tr></thead>
          <tbody>${accRows || `<tr><td colspan="7"><div class="empty">No accounts match “${esc(state.search)}”.</div></td></tr>`}</tbody>
        </table>
        </div>
      </div>

      <div class="panel" style="padding:14px;margin-top:14px">
        <div class="section-head" style="margin-top:0"><span class="section-title">What keeps showing up</span><span class="section-sub">${(learned?.rules || []).length} rules · ${(learned?.measured?.measured_rules || []).length} measured so far</span></div>
        <div class="rule-list">${rules}</div>
        <div class="section-head"><span class="section-title">Sources</span></div>
        ${sources}
      </div>`;
  }

  /* ---------------- studio ---------------- */
  function win(title, tag, bodyHtml, cls) {
    return `<div class="win">
      <div class="win-bar"><span class="win-dots"><i></i><i></i><i></i></span><span class="win-title">${esc(title)}</span><span class="win-tag">${esc(tag || "")}</span></div>
      <div class="win-body ${cls || ""}">${bodyHtml}</div>
    </div>`;
  }
  function renderStudio() {
    const p1 = byId.get("forq-001") || posts[0];
    const hookList = p1?.hook?.candidates
      ?.map(
        (c) =>
          `<div class="hook-item ${c.n === p1.hook.chosen_n ? "is-picked" : ""} ${c.eligible ? "" : "is-inelig"}"><span class="h-n">${c.n}</span><span>${esc(c.text)} <span class="h-pat">${esc(c.pattern)} · ${c.words}w</span></span><span class="h-n">${c.score}</span></div>`
      )
      .join("");
    const lastSlidesPost = [...posts].filter((p) => p.slides?.length).sort((a, b) => {
      const ta = Math.max(...a.history.filter((h) => h.role === "Slides").map((h) => +new Date(h.at)), 0);
      const tb = Math.max(...b.history.filter((h) => h.role === "Slides").map((h) => +new Date(h.at)), 0);
      return tb - ta;
    })[0];
    const ls = lastSlidesPost ? lastSlidesPost.slides.find((s) => s.type === "app") || lastSlidesPost.slides[0] : null;
    const checkPost = posts.find((p) => sentBackCount(p) > 0) || posts.find((p) => p.check_status === "passed");
    const capPost = posts.find((p) => p.caption && p.id === "forq-002") || posts.find((p) => p.caption);
    const makingPost = byStatus("making")[0];
    const queue = MF.queue?.waiting || [];
    const log = (MF.runLog || []).slice(-14);
    const windows = [];
    if (p1?.hook) windows.push(win("Hooks", `${p1.id} · 12 hooks, pick #${p1.hook.chosen_n}`, `<div class="hook-list">${hookList}</div><div class="small muted" style="margin-top:8px">chosen: “${esc(p1.hook.chosen)}” · ${esc(p1.hook.chosen_pattern)}</div>`));
    if (ls)
      windows.push(
        win(
          "Slides",
          `${lastSlidesPost.id} · slide ${ls.n} of ${lastSlidesPost.slides_planned}`,
          `<div class="win-slide">${thumb(ls)}<div><div style="font-weight:600;color:var(--ink);line-height:1.3">${esc(ls.headline)}</div><div class="metric-list" style="margin-top:6px">${(ls.metrics?.texts || [])
            .map((t) => `<span><b>${esc(t.role)}</b> ${t.fontSize}px · x${t.x} y${t.y} · ${t.w}×${t.h}</span>`)
            .join("")}<span><b>canvas</b> 1080×1920 · overflow ${ls.metrics?.overflowX || ls.metrics?.overflowY ? "yes" : "none"}</span></div></div></div>`
        )
      );
    if (checkPost)
      windows.push(
        win(
          "Checker",
          `${checkPost.id} · ${checkPost.checks.filter((c) => c.pass).length}/${checkPost.checks.length} passed`,
          `<div class="check-row"><span class="tick">${tick}</span><span><span class="check-label">${sentBackCount(checkPost) ? "Sent back, fixed, passed" : "Passed first time"}</span><span class="check-detail">${esc(((checkPost.history.find((h) => /sent it back/.test(h.action)) || {}).detail || "no failures on the first pass").slice(0, 140))}</span></span></div>
           ${checkPost.checks.map((c) => `<div class="check-row ${c.pass ? "" : "is-fail"}"><span class="tick">${c.pass ? tick : "!"}</span><span><span class="check-label">${esc(c.label)}</span><span class="check-detail">${esc(c.detail)}</span></span></div>`).join("")}`
        )
      );
    if (capPost?.caption)
      windows.push(
        win(
          "Captions",
          `${capPost.id} · ${capPost.caption.chars} chars · ${capPost.caption.hashtags.length} hashtags`,
          `<div class="caption-box">${esc(capPost.caption.text)}</div><div class="metric-list" style="margin-top:8px"><span><b>first line</b> ${esc(capPost.caption.lines[0])}</span><span><b>argue</b> ${esc(capPost.argue)}</span><span><b>hashtags</b> ${esc(capPost.caption.hashtags.join(" "))}</span></div>`
        )
      );
    windows.push(
      win(
        "Poster",
        `${queue.length} waiting · ${counts.posted} posted`,
        queue
          .map(
            (q) => `<div class="queue-row"><span>${thumb({ file: q.assets[0].replace(/^site\//, "") })}</span><span><span class="q-title">${esc(q.post_id)} · ${esc(formatLabel[q.format] || q.format)}</span><span class="q-meta">${esc(q.due_at_london)} · ${q.slides} slides · ${q.caption ? q.caption.length + " chars" : "no caption"}</span></span><span class="q-state">waiting for your yes</span></div>`
          )
          .join("") + `<div class="small muted" style="margin-top:8px">Queue validated. Buffer payloads sit in data/queue.json. Nothing posts without Henry's yes.</div>`
      )
    );
    if (makingPost)
      windows.push(
        win(
          "Slides · in progress",
          `${makingPost.id} · ${makingPost.slides_built} of ${makingPost.slides_planned}`,
          `<div class="slide-grid">${Array.from({ length: Math.min(makingPost.slides_planned, 6) })
            .map((_, i) => (makingPost.slides[i] ? thumb(makingPost.slides[i]) : '<span class="thumb is-empty"></span>'))
            .join("")}</div><div class="small muted" style="margin-top:8px">“${esc(makingPost.hook?.chosen || makingPost.idea)}” · ${esc(makingPost.slides_built)} built, ${makingPost.slides_planned - makingPost.slides_built} to go</div>`
        )
      );
    windows.push(win("Planner", "run log", `<div class="term-block">${log.map((l) => `<div><b>${esc(l.role)}</b> ${esc(l.action)} — ${esc(l.detail)}</div>`).join("") || "<div>No runs yet.</div>"}</div>`, "term"));
    windows.push(
      win(
        "Scout",
        `${research.posts.length} posts · ${research.accounts.length} accounts`,
        `<div class="term-block">${research.sources.map((s) => `<div><b>${esc(s.publisher)}</b> ${esc(s.title)}</div>`).join("")}<div><b>formats</b> ${research.formats.map((f) => `${esc(f.name)} ${f.median_save_rate}%`).join(" · ")}</div><div><b>outliers</b> ${research.outlier_watch.map((o) => `${esc(o.handle)} ${fmtCompact(o.views)} / ${fmt(o.followers_recorded)} followers / ${o.outlier_multiple}×`).join(" · ")}</div></div>`,
        "term"
      )
    );
    windows.push(
      win(
        "Learner",
        `${(learned?.measured?.measured_rules || []).length} measured · ${(learned?.rules || []).length} research`,
        `<div class="metric-list"><span><b>posts with metrics</b> ${learned?.posts_posted_with_metrics || 0}</span><span><b>keep</b> save rate ≥ ${learned?.measured?.niche_median_save_rate ?? 4}% or completion ≥ 50%</span><span><b>kill</b> under 0.5× account median after 3 posts</span><span><b>replicate</b> 10× account median → same skeleton in 24 h</span></div><div class="small muted" style="margin-top:8px">${esc(learned?.note || "")}</div>`
      )
    );
    $("#view-studio").innerHTML = `
      <div class="section-head"><div><div class="section-title">Studio · live agent windows</div><div class="section-sub">Every window reads the current pipeline state: hooks, slide layout metrics, checks, captions, queue, run log.</div></div></div>
      <div class="studio-grid">${windows.join("")}</div>`;
  }

  /* ---------------- calendar ---------------- */
  function monthGrid(year, month, slotByDate, todayStr) {
    const first = new Date(Date.UTC(year, month - 1, 1));
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const startDow = (first.getUTCDay() + 6) % 7;
    const dows = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const name = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
    let cells = dows.map((d) => `<div class="cal-dow">${d}</div>`).join("");
    for (let i = 0; i < startDow; i++) cells += '<div class="cal-cell is-blank"></div>';
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const slots = slotByDate[ds] || [];
      const isToday = ds === todayStr;
      let inner = `<span class="d">${d}</span>`;
      for (const s of slots) {
        if (s.status === "waiting") {
          const p = byId.get(s.post_id);
          inner += `<button class="slot is-waiting" type="button" data-post="${s.post_id}" title="${esc(p.hook?.chosen || p.idea)}">${p.slides?.[0] ? `<img src="${esc(p.slides[0].file)}" alt="">` : ""}<span class="s-time">${s.time}</span><span class="s-title">${esc(p.hook?.chosen || p.idea)}</span></button>`;
        } else if (s.status === "open") {
          inner += `<div class="slot is-open"><span class="s-time">${s.time}</span><span class="s-title">open</span></div>`;
        } else if (s.status === "passed") {
          inner += `<div class="slot is-passed"><span class="s-time">${s.time}</span><span class="s-title">—</span></div>`;
        }
      }
      cells += `<div class="cal-cell ${isToday ? "is-today" : ""}">${inner}</div>`;
    }
    return `<div class="cal"><h3>${name}</h3><div class="cal-grid">${cells}</div></div>`;
  }
  function renderCalendar() {
    const slotByDate = {};
    for (const day of calendar.days) slotByDate[day.date] = day.slots;
    const todayStr = "2026-12-29";
    $("#view-calendar").innerHTML = `
      <div class="section-head"><div><div class="section-title">Calendar · ${esc(app.factory.goal)}</div><div class="section-sub">${calendar.filled} waiting · ${calendar.open} open slots · 29 Dec – 4 Jan · ${esc(calendar.timezone)} · slots ${calendar.grid.join(" / ")}</div></div></div>
      <div class="cal-wrap">
        ${monthGrid(2026, 12, slotByDate, todayStr)}
        ${monthGrid(2027, 1, slotByDate, todayStr)}
      </div>
      <div class="cal-legend"><span>${calendar.filled} waiting for your yes</span><span>${calendar.open} open slots</span><span>Days outside 29 Dec – 4 Jan are not planned yet.</span></div>`;
  }

  /* ---------------- drawer ---------------- */
  function openDrawer(id) {
    const p = byId.get(id);
    if (!p) return;
    state.drawer = id;
    const slides = p.slides || [];
    const slideHtml = Array.from({ length: Math.max(p.slides_planned || 0, slides.length) })
      .map((_, i) => {
        if (slides[i]) return `<a class="thumb" href="${esc(slides[i].file)}" target="_blank" rel="noopener" title="slide ${i + 1}"><img src="${esc(slides[i].file)}" alt=""></a>`;
        return `<span class="thumb is-empty" title="not built yet"></span>`;
      })
      .join("");
    const hookHtml = p.hook
      ? `<h4>Hook · ${p.hook.written} of ${p.hook.total} written${p.hook.chosen ? ` · pick #${p.hook.chosen_n} (${esc(p.hook.chosen_pattern)})` : ""}</h4>
         ${p.hook.chosen ? `<div class="caption-box" style="font-weight:600">${esc(p.hook.chosen)}</div>` : '<div class="empty">All 12 hooks are not written yet — no pick.</div>'}
         <div class="hook-list" style="margin-top:8px">${(p.hook.candidates || [])
           .map((c) => `<div class="hook-item ${c.n === p.hook.chosen_n ? "is-picked" : ""} ${c.eligible ? "" : "is-inelig"}"><span class="h-n">${c.n}</span><span>${esc(c.text)} <span class="h-pat">${esc(c.pattern)} · ${c.words}w</span></span><span class="h-n">${c.score}</span></div>`)
           .join("")}</div>
         ${p.hook.stack ? `<div class="kv" style="margin-top:10px"><dt>visual</dt><dd>${esc(p.hook.stack.visual)}</dd><dt>text</dt><dd>${esc(p.hook.stack.text)}</dd><dt>verbal</dt><dd>${esc(p.hook.stack.verbal)}</dd></div>` : ""}`
      : `<h4>Hook</h4><div class="empty">Not written yet — this post is still in Found.</div>`;
    const checksHtml = p.checks?.length
      ? `<h4>Checks · ${p.checks.filter((c) => c.pass).length} of ${p.checks.length} passed</h4>${p.checks
          .map((c) => `<div class="check-row ${c.pass ? "" : "is-fail"}"><span class="tick">${c.pass ? tick : "!"}</span><span><span class="check-label">${esc(c.label)}</span><span class="check-detail">${esc(c.detail)}</span></span></div>`)
          .join("")}`
      : `<h4>Checks</h4><div class="empty">${p.status === "found" || p.status === "writing" ? "Not checked yet." : "Runs when all slides are built."}</div>`;
    const capHtml = p.caption
      ? `<h4>Caption · ${p.caption.chars} chars · ${p.caption.hashtags.length} hashtags</h4><div class="caption-box">${esc(p.caption.text)}</div>`
      : `<h4>Caption</h4><div class="empty">${p.status === "waiting" || p.status === "making" ? "Written after the slides pass the checker." : "Not written yet."}</div>`;
    const srcHtml = (p.sources || []).map((s) => `<div class="src-list"><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)} ↗</a></div>`).join("") || '<div class="empty">No sources yet.</div>';
    const histHtml = (p.history || [])
      .slice()
      .reverse()
      .map((h) => `<div class="hist-row"><span class="h-role">${esc(h.role)}</span><span><span class="h-act">${esc(h.action)}</span>${h.detail ? `<span class="h-detail">${esc(h.detail)}</span>` : ""}</span></div>`)
      .join("");
    $("#drawer").innerHTML = `
      <div class="drawer-head"><h2>${esc(p.idea)}</h2><button class="icon-btn" type="button" id="drawer-close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <div class="drawer-meta"><span>${esc(statusLabel[p.status] || p.status)}</span><span>${esc(formatLabel[p.format] || p.format)}</span>${p.slot ? `<span>${esc(p.slot.label)}</span>` : ""}${p.slides_planned ? `<span>${p.slides_built || 0} of ${p.slides_planned} slides</span>` : ""}${p.check_status === "passed" ? "<span>checks passed</span>" : p.check_status === "sent_back" ? "<span>sent back</span>" : ""}</div>
      <dl class="kv">
        <dt>For</dt><dd>${esc(p.audience)}</dd>
        <dt>Argue</dt><dd>${esc(p.argue)}</dd>
        <dt>One idea</dt><dd>${esc(p.claim)}</dd>
        ${p.question ? `<dt>Question</dt><dd>${esc(p.question)}</dd>` : ""}
        ${p.send_to ? `<dt>Send to</dt><dd>${esc(p.send_to)}</dd>` : ""}
        <dt>Skeleton</dt><dd>${esc(p.skeleton.handle)} · ${esc(p.skeleton.format)}${p.skeleton.outlier_multiple ? ` · ${p.skeleton.outlier_multiple}× outlier` : ""} · <a class="link" href="${esc(p.skeleton.url)}" target="_blank" rel="noopener">post ↗</a><br><span class="muted small">${esc(p.skeleton.note || "")}</span></dd>
      </dl>
      ${p.slides_planned ? `<h4>Slides</h4><div class="slide-grid">${slideHtml}</div>` : ""}
      ${hookHtml}
      ${checksHtml}
      ${capHtml}
      <h4>Sources</h4>${srcHtml}
      <h4>History</h4><div class="history">${histHtml}</div>`;
    $("#drawer").hidden = false;
    $("#scrim").hidden = false;
  }
  function closeDrawer() {
    state.drawer = null;
    $("#drawer").hidden = true;
    $("#scrim").hidden = true;
  }

  /* ---------------- popover (post gate) ---------------- */
  function renderPopover() {
    const pop = $("#popover");
    if (!state.popover) {
      pop.hidden = true;
      return;
    }
    const waiting = posts.filter((p) => p.status === "waiting").sort((a, b) => new Date(a.slot.iso) - new Date(b.slot.iso));
    pop.innerHTML = `
      <h3>Nothing posts without Henry's yes</h3>
      <p>${waiting.length} posts are parked in Waiting for you. Approving one is Henry's call; the Poster then has a Buffer-ready payload for it.</p>
      <div class="popover-list">${waiting.map((p) => `<div><span>${timeOf(p.slot.iso)} · ${esc(p.hook?.chosen || p.idea)}</span><span class="muted">${esc(dateOf(p.slot.iso))}</span></div>`).join("")}</div>
      <div class="popover-actions"><button class="btn-primary" type="button" id="pop-calendar">Open calendar</button><button class="btn-ghost" type="button" id="pop-close">Close</button></div>`;
    pop.hidden = false;
  }

  /* ---------------- render dispatcher ---------------- */
  function render() {
    renderTop();
    if (state.view === "board") renderBoard();
    else if (state.view === "overview") renderOverview();
    else if (state.view === "research") renderResearch();
    else if (state.view === "studio") renderStudio();
    else if (state.view === "calendar") renderCalendar();
  }

  /* ---------------- events ---------------- */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-post], [data-goto], [data-href], [data-view]");
    if (e.target.closest("#post-all")) {
      state.popover = !state.popover;
      renderPopover();
      return;
    }
    if (e.target.closest("#pop-close")) { state.popover = false; renderPopover(); return; }
    if (e.target.closest("#pop-calendar")) { state.popover = false; renderPopover(); setView("calendar"); return; }
    if (e.target.closest("#drawer-close") || e.target.id === "scrim") { closeDrawer(); return; }
    if (e.target.closest("#theme-toggle")) {
      state.theme = state.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = state.theme;
      localStorage.setItem("mf-theme", state.theme);
      renderTop();
      return;
    }
    if (e.target.closest("#brand-btn")) { setView("board"); return; }
    if (t) {
      if (t.dataset.view) { setView(t.dataset.view); return; }
      if (t.dataset.goto) { state.popover = false; renderPopover(); setView(t.dataset.goto); return; }
      if (t.dataset.post) { openDrawer(t.dataset.post); return; }
      if (t.dataset.href) { window.open(t.dataset.href, "_blank", "noopener"); return; }
    }
    const tab = e.target.closest(".tab");
    if (tab) setView(tab.dataset.view);
    if (!e.target.closest("#popover") && !e.target.closest("#post-all") && state.popover) { state.popover = false; renderPopover(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeDrawer(); state.popover = false; renderPopover(); }
    if (e.key === "Enter" && document.activeElement?.dataset?.href) window.open(document.activeElement.dataset.href, "_blank", "noopener");
  });
  $("#search").addEventListener("input", (e) => {
    state.search = e.target.value.trim();
    render();
  });

  document.documentElement.dataset.theme = state.theme;
  render();
})();
