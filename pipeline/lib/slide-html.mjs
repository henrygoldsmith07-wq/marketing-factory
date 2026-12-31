import path from "node:path";
import { FONTS, PHOTOS, APP_MEDIA, SITE, fileUrl, wordCount } from "./util.mjs";

export const THEMES = {
  green: { bg: "#1d5c43", fg: "#f7f3e8", sub: "#d9ead9", accent: "#a8e6c3" },
  ink: { bg: "#17150f", fg: "#f7f3e8", sub: "#cfc8b8", accent: "#a8e6c3" },
  oat: { bg: "#efe5d2", fg: "#17150f", sub: "#4d473b", accent: "#1d5c43" },
  amber: { bg: "#d97a2b", fg: "#1b1206", sub: "#2a1c0a", accent: "#1b1206" },
};

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function fontCss() {
  return `
@font-face { font-family: 'Anton'; src: url('${fileUrl(path.join(FONTS, "Anton-Regular.ttf"))}') format('truetype'); font-weight: 400; font-display: block; }
@font-face { font-family: 'Inter'; src: url('${fileUrl(path.join(FONTS, "Inter.ttf"))}') format('truetype'); font-weight: 100 900; font-display: block; }`;
}

function baseCss() {
  return `
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: 1080px; height: 1920px; overflow: hidden; background: #111; }
.slide { position: relative; width: 1080px; height: 1920px; overflow: hidden; font-family: 'Inter', sans-serif; background: #f1ebdd; color: #17150f; -webkit-font-smoothing: antialiased; }
.photo { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.shade-top { position: absolute; left: 0; right: 0; top: 0; height: 62%; background: linear-gradient(180deg, rgba(10,9,7,.76) 0%, rgba(10,9,7,.34) 46%, rgba(10,9,7,0) 100%); }
.shade-bottom { position: absolute; left: 0; right: 0; bottom: 0; height: 66%; background: linear-gradient(0deg, rgba(10,9,7,.9) 0%, rgba(10,9,7,.5) 46%, rgba(10,9,7,0) 100%); }
.kicker { position: absolute; left: 72px; top: 150px; font-weight: 700; font-size: 30px; letter-spacing: .16em; color: #ffffff; opacity: .94; }
.kicker-ink { color: #6b6355; opacity: 1; }
.cover-head { position: absolute; left: 72px; right: 118px; top: 216px; font-family: 'Anton'; line-height: .97; color: #ffffff; text-shadow: 0 6px 34px rgba(0,0,0,.28); }
.cover-foot { position: absolute; left: 72px; right: 150px; bottom: 286px; display: flex; gap: 18px; align-items: flex-start; font-weight: 600; font-size: 36px; line-height: 1.28; color: #ffffff; }
.dot { flex: 0 0 16px; width: 16px; height: 16px; border-radius: 50%; background: #8fe3b0; margin-top: 14px; }
.index { position: absolute; right: 72px; top: 150px; font-weight: 700; font-size: 32px; letter-spacing: .08em; color: #ffffff; opacity: .92; }
.li-block { position: absolute; left: 72px; right: 150px; bottom: 292px; }
.li-head { font-family: 'Anton'; line-height: .99; color: #ffffff; }
.li-sub { margin-top: 24px; font-weight: 600; font-size: 38px; line-height: 1.25; color: rgba(255,255,255,.9); }
.card .big { position: absolute; left: 72px; right: 72px; top: 430px; font-family: 'Anton'; line-height: .9; letter-spacing: -.01em; }
.card .card-head { position: absolute; left: 72px; right: 96px; top: 880px; font-family: 'Anton'; font-size: 86px; line-height: 1.02; }
.card .card-sub { position: absolute; left: 72px; right: 120px; top: 1160px; font-weight: 600; font-size: 42px; line-height: 1.3; }
.card .brand { position: absolute; left: 72px; bottom: 150px; font-family: 'Anton'; font-size: 42px; letter-spacing: .01em; }
.card .rule { position: absolute; left: 72px; top: 360px; width: 96px; height: 10px; border-radius: 5px; }
.app-head { position: absolute; left: 72px; right: 96px; top: 196px; font-family: 'Anton'; font-size: 92px; line-height: 1.0; color: #17150f; }
.app-sub { position: absolute; left: 72px; right: 110px; top: 330px; font-weight: 600; font-size: 38px; line-height: 1.3; color: #5a5346; }
.phone { position: absolute; left: 50%; top: 452px; transform: translateX(-50%); width: 548px; height: 1107px; border-radius: 58px; border: 10px solid #17150f; overflow: hidden; background: #fff; box-shadow: 0 34px 70px rgba(23,21,15,.22); }
.phone img { width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block; }
.brand-ink { position: absolute; left: 72px; bottom: 150px; font-family: 'Anton'; font-size: 42px; color: #17150f; }
.app-url { position: absolute; left: 246px; bottom: 162px; font-weight: 500; font-size: 28px; color: #7a7264; }
.ba-half { position: absolute; left: 0; right: 0; height: 960px; padding: 0 72px; display: flex; flex-direction: column; justify-content: center; }
.ba-before { top: 0; background: #efe5d2; color: #17150f; }
.ba-after { top: 960px; background: #1d5c43; color: #f7f3e8; }
.ba-label { font-weight: 700; font-size: 32px; letter-spacing: .2em; margin-bottom: 34px; opacity: .85; }
.ba-text { font-family: 'Anton'; line-height: 1.0; }
.ba-arrow { position: absolute; left: 50%; top: 960px; transform: translate(-50%, -50%); width: 104px; height: 104px; border-radius: 50%; background: #17150f; color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 54px; font-weight: 700; z-index: 3; border: 8px solid #f7f3e8; }
.meme-shade { position: absolute; inset: 0; background: rgba(10,9,7,.18); }
.meme-top { position: absolute; left: 58px; right: 58px; top: 150px; text-align: center; font-family: 'Anton'; line-height: 1.02; color: #ffffff; text-shadow: 4px 4px 0 #0b0a08, -4px 4px 0 #0b0a08, 4px -4px 0 #0b0a08, -4px -4px 0 #0b0a08, 0 5px 0 #0b0a08, 5px 0 0 #0b0a08, -5px 0 0 #0b0a08, 0 -5px 0 #0b0a08, 0 10px 26px rgba(0,0,0,.45); }
.meme-bottom { position: absolute; left: 58px; right: 58px; bottom: 286px; text-align: center; font-family: 'Anton'; line-height: 1.02; color: #ffffff; text-shadow: 4px 4px 0 #0b0a08, -4px 4px 0 #0b0a08, 4px -4px 0 #0b0a08, -4px -4px 0 #0b0a08, 0 5px 0 #0b0a08, 5px 0 0 #0b0a08, -5px 0 0 #0b0a08, 0 -5px 0 #0b0a08, 0 10px 26px rgba(0,0,0,.45); }
.meme-brand { position: absolute; right: 72px; bottom: 158px; font-weight: 700; font-size: 30px; color: #ffffff; opacity: .88; letter-spacing: .02em; }
.re-head { position: absolute; left: 72px; right: 140px; bottom: 420px; font-family: 'Anton'; line-height: .99; color: #ffffff; text-shadow: 0 6px 30px rgba(0,0,0,.3); }
.re-sub { position: absolute; left: 72px; right: 150px; bottom: 300px; font-weight: 600; font-size: 40px; line-height: 1.28; color: rgba(255,255,255,.9); }
.end { background: #17150f; }
.end-dot { position: absolute; left: 72px; top: 640px; width: 28px; height: 28px; border-radius: 50%; background: #8fe3b0; }
.end-head { position: absolute; left: 72px; right: 110px; top: 710px; font-family: 'Anton'; font-size: 118px; line-height: 1.0; color: #f7f3e8; }
.end-sub { position: absolute; left: 72px; right: 120px; top: 1120px; font-weight: 600; font-size: 40px; line-height: 1.3; color: #cfc8b8; }
.end-brand { position: absolute; left: 72px; bottom: 150px; font-family: 'Anton'; font-size: 46px; color: #f7f3e8; }
.end-url { position: absolute; left: 246px; bottom: 160px; font-weight: 500; font-size: 28px; color: #9a9384; }
.end-cta { position: absolute; left: 72px; right: 110px; top: 1330px; font-weight: 600; font-size: 30px; line-height: 1.25; color: #cfc8b8; }
.paper { background-color: #f4efe4; background-image: radial-gradient(rgba(23,21,15,.06) 1px, transparent 1.3px), radial-gradient(rgba(23,21,15,.035) 1px, transparent 1.3px); background-size: 13px 13px, 21px 21px; background-position: 0 0, 7px 11px; }
.lc-kicker { position: absolute; left: 64px; top: 150px; font-weight: 700; font-size: 30px; letter-spacing: .16em; color: #f2b45f; }
.lc-head { position: absolute; left: 60px; right: 70px; top: 214px; font-family: 'Anton'; line-height: .95; color: #f7f3e8; }
.lc-head .accent { color: #f2b45f; }
.lc-sub { position: absolute; left: 64px; right: 120px; top: 690px; font-weight: 650; font-size: 40px; line-height: 1.25; color: #cfc8b8; }
.lc-phones { position: absolute; left: 0; right: 0; top: 830px; height: 780px; overflow: hidden; }
.lc-phone { position: absolute; width: 312px; height: 676px; border-radius: 38px; border: 9px solid #0b0a08; overflow: hidden; background: #fff; box-shadow: 0 30px 60px rgba(0,0,0,.5); }
.lc-phone img { width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block; }
.lc-phone.p1 { left: 70px; top: 70px; transform: rotate(-7deg); }
.lc-phone.p2 { left: 384px; top: 0; z-index: 2; }
.lc-phone.p3 { left: 698px; top: 70px; transform: rotate(7deg); }
.lc-brand { position: absolute; left: 64px; bottom: 140px; font-family: 'Anton'; font-size: 40px; color: #f7f3e8; }
.lc-url { position: absolute; right: 64px; bottom: 150px; font-weight: 500; font-size: 28px; color: #9a9384; }
.la-index { position: absolute; right: 64px; top: 150px; font-weight: 700; font-size: 30px; letter-spacing: .08em; color: #6b6355; }
.la-icon { position: absolute; left: 64px; top: 148px; width: 112px; height: 112px; border-radius: 26px; object-fit: cover; box-shadow: 0 10px 26px rgba(23,21,15,.18); background: #ffffff; }
.la-name { position: absolute; left: 202px; right: 120px; top: 140px; font-family: 'Anton'; font-size: 86px; line-height: 1; color: #17150f; }
.la-tag { position: absolute; left: 204px; right: 110px; top: 238px; font-weight: 600; font-size: 34px; line-height: 1.2; color: #5a5346; }
.la-body { position: absolute; left: 64px; right: 72px; top: 372px; font-weight: 500; font-size: 37px; line-height: 1.42; color: #2a2721; }
.la-shots { position: absolute; left: 0; right: 0; top: 690px; display: flex; justify-content: center; gap: 58px; }
.la-shot { width: 300px; height: 650px; border-radius: 36px; border: 9px solid #17150f; overflow: hidden; background: #fff; box-shadow: 0 26px 54px rgba(23,21,15,.22); }
.la-shot img { width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block; }
.la-brand { position: absolute; left: 64px; bottom: 140px; font-family: 'Anton'; font-size: 40px; color: #17150f; }
.la-note { position: absolute; right: 64px; bottom: 150px; font-weight: 500; font-size: 28px; color: #7a7264; }
`;
}

function headSize(text, map) {
  const n = wordCount(text);
  for (const [max, size] of map) if (n <= max) return size;
  return map[map.length - 1][1];
}

function bigSize(text) {
  const n = String(text).length;
  if (n <= 2) return 420;
  if (n <= 3) return 360;
  if (n <= 4) return 310;
  if (n <= 6) return 250;
  return 205;
}

function photoSrc(name) {
  return fileUrl(path.join(PHOTOS, name));
}
function appSrc(screen) {
  return fileUrl(path.join(APP_MEDIA, "forq", screen + ".jpg"));
}
function siteSrc(rel) {
  return fileUrl(path.join(SITE, rel));
}

/**
 * Build the full HTML for one slide.
 * ctx: { post, index, total, hook }
 */
export function slideHtml(spec, ctx) {
  const { post } = ctx;
  const hook = post.hook?.chosen || post.hook_planned || post.idea;
  const theme = THEMES[spec.theme || "oat"];
  let body = "";
  let bg = "#f1ebdd";

  if (spec.type === "cover") {
    const size = headSize(hook, [[3, 168], [5, 142], [6, 126], [7, 112], [8, 104]]);
    bg = "#0d0c0a";
    body = `
  <img class="photo" src="${photoSrc(spec.photo)}" alt="">
  <div class="shade-top"></div><div class="shade-bottom"></div>
  <div class="kicker" data-measure data-role="kicker" data-fg="#ffffff" data-bg="#0d0c0a">${esc(spec.kicker)}</div>
  <div class="cover-head" data-measure data-role="headline" data-fg="#ffffff" data-bg="#0d0c0a" style="font-size:${size}px">${esc(hook)}</div>
  <div class="cover-foot" data-measure data-role="sub" data-fg="#ffffff" data-bg="#0d0c0a" data-right-safe="150"><span class="dot"></span><span>${esc(spec.foot)}</span></div>`;
  } else if (spec.type === "list_item") {
    const size = headSize(spec.headline, [[3, 118], [4, 104], [5, 96], [6, 88]]);
    bg = "#0d0c0a";
    body = `
  <img class="photo" src="${photoSrc(spec.photo)}" alt="">
  <div class="shade-bottom"></div>
  <div class="index" data-measure data-role="kicker" data-fg="#ffffff" data-bg="#0d0c0a">${esc(spec.index)}</div>
  <div class="li-block">
    <div class="li-head" data-measure data-role="headline" data-fg="#ffffff" data-bg="#0d0c0a" data-right-safe="150" style="font-size:${size}px">${esc(spec.headline)}</div>
    <div class="li-sub" data-measure data-role="sub" data-fg="#ffffff" data-bg="#0d0c0a" data-right-safe="150">${esc(spec.sub)}</div>
  </div>`;
  } else if (spec.type === "text_card") {
    bg = theme.bg;
    const size = bigSize(spec.big);
    const bigFits = String(spec.big).length <= 6 ? size : Math.min(size, 200);
    body = `
  <div class="slide card" style="background:${theme.bg};color:${theme.fg}">
  <div class="kicker" style="color:${theme.fg};opacity:.8" data-measure data-role="kicker" data-fg="${theme.fg}" data-bg="${theme.bg}">${esc(spec.kicker || "FORQ · DEMO WEEK")}</div>
  <div class="rule" style="background:${theme.accent}"></div>
  <div class="big" style="color:${theme.fg};font-size:${bigFits}px" data-measure data-role="headline" data-fg="${theme.fg}" data-bg="${theme.bg}">${esc(spec.big)}</div>
  <div class="card-head" style="color:${theme.fg}" data-measure data-role="headline" data-fg="${theme.fg}" data-bg="${theme.bg}">${esc(spec.headline)}</div>
  <div class="card-sub" style="color:${theme.sub}" data-measure data-role="sub" data-fg="${theme.fg}" data-bg="${theme.bg}">${esc(spec.sub)}</div>
  <div class="brand" style="color:${theme.fg}" data-measure data-role="brand" data-fg="${theme.fg}" data-bg="${theme.bg}">Forq</div>
  </div>`;
    return wrapHtml(body, ctx, spec);
  } else if (spec.type === "app") {
    bg = "#f1ebdd";
    const size = headSize(spec.headline, [[3, 108], [4, 100], [5, 92], [6, 84]]);
    body = `
  <div class="kicker kicker-ink" data-measure data-role="kicker" data-fg="#6b6355" data-bg="#f1ebdd">FORQ · DEMO WEEK</div>
  <div class="app-head" data-measure data-role="headline" data-fg="#17150f" data-bg="#f1ebdd" style="font-size:${size}px">${esc(spec.headline)}</div>
  <div class="app-sub" data-measure data-role="sub" data-fg="#5a5346" data-bg="#f1ebdd">${esc(spec.sub)}</div>
  <div class="phone"><img src="${appSrc(spec.screen)}" alt="Forq app screen: ${esc(spec.screen)}"></div>
  <div class="brand-ink" data-measure data-role="brand" data-fg="#17150f" data-bg="#f1ebdd">Forq</div>
  <div class="app-url" data-measure data-role="brand" data-fg="#7a7264" data-bg="#f1ebdd">food-shopping-os.vercel.app</div>`;
  } else if (spec.type === "before_after") {
    const bs = headSize(spec.before_text, [[4, 112], [6, 96], [8, 84]]);
    const as = headSize(spec.after_text, [[4, 112], [6, 96], [8, 84]]);
    bg = "#efe5d2";
    body = `
  <div class="ba-half ba-before">
    <div class="ba-label" data-measure data-role="kicker" data-fg="#17150f" data-bg="#efe5d2">${esc(spec.before_label)}</div>
    <div class="ba-text" data-measure data-role="headline" data-fg="#17150f" data-bg="#efe5d2" style="font-size:${bs}px">${esc(spec.before_text)}</div>
  </div>
  <div class="ba-half ba-after">
    <div class="ba-label" data-measure data-role="kicker" data-fg="#f7f3e8" data-bg="#1d5c43">${esc(spec.after_label)}</div>
    <div class="ba-text" data-measure data-role="headline" data-fg="#f7f3e8" data-bg="#1d5c43" style="font-size:${as}px">${esc(spec.after_text)}</div>
  </div>
  <div class="ba-arrow">↓</div>`;
  } else if (spec.type === "meme") {
    bg = "#0d0c0a";
    const ts = headSize(hook, [[4, 108], [6, 92], [8, 80]]);
    const bs = headSize(spec.bottom, [[4, 108], [6, 92], [8, 80]]);
    body = `
  <img class="photo" src="${photoSrc(spec.photo)}" alt="">
  <div class="meme-shade"></div>
  <div class="meme-top" data-measure data-role="headline" data-fg="#ffffff" data-bg="#0d0c0a" style="font-size:${ts}px">${esc(hook)}</div>
  <div class="meme-bottom" data-measure data-role="sub" data-fg="#ffffff" data-bg="#0d0c0a" style="font-size:${bs}px">${esc(spec.bottom)}</div>
  <div class="meme-brand" data-measure data-role="brand" data-fg="#ffffff" data-bg="#0d0c0a">Forq</div>`;
  } else if (spec.type === "reaction") {
    bg = "#0d0c0a";
    const size = headSize(hook, [[3, 116], [5, 100], [6, 92], [7, 86], [8, 80]]);
    body = `
  <img class="photo" src="${photoSrc(spec.photo)}" alt="">
  <div class="shade-top"></div><div class="shade-bottom"></div>
  <div class="kicker" data-measure data-role="kicker" data-fg="#ffffff" data-bg="#0d0c0a">${esc(spec.kicker || "FORQ · DEMO WEEK")}</div>
  <div class="re-head" data-measure data-role="headline" data-fg="#ffffff" data-bg="#0d0c0a" data-right-safe="140" style="font-size:${size}px">${esc(hook)}</div>
  <div class="re-sub" data-measure data-role="sub" data-fg="#ffffff" data-bg="#0d0c0a" data-right-safe="150">${esc(spec.sub)}</div>`;
  } else if (spec.type === "end") {
    bg = "#17150f";
    body = `
  <div class="end-dot"></div>
  <div class="end-head" data-measure data-role="headline" data-fg="#f7f3e8" data-bg="#17150f">${esc(spec.headline)}</div>
  <div class="end-sub" data-measure data-role="sub" data-fg="#cfc8b8" data-bg="#17150f">${esc(spec.sub)}</div>
  <div class="end-cta" data-measure data-role="foot" data-fg="#cfc8b8" data-bg="#17150f">Sources in the caption · full list linked in bio</div>
  <div class="end-brand" data-measure data-role="brand" data-fg="#f7f3e8" data-bg="#17150f">Forq</div>
  <div class="end-url" data-measure data-role="brand" data-fg="#9a9384" data-bg="#17150f">food-shopping-os.vercel.app</div>`;
  } else if (spec.type === "listicle_cover") {
    bg = "#14120e";
    const m = hook.match(/^(\d+)\s+(.*)$/);
    const headHtml = m ? `<span class="accent">${esc(m[1])}</span> ${esc(m[2])}` : esc(hook);
    const size = headSize(hook, [[4, 172], [6, 148], [7, 130], [8, 118]]);
    body = `
  <div class="slide" style="background:#14120e">
  <div class="lc-kicker" data-measure data-role="kicker" data-fg="#f2b45f" data-bg="#14120e">${esc(spec.kicker)}</div>
  <div class="lc-head" data-measure data-role="headline" data-fg="#f7f3e8" data-bg="#14120e" style="font-size:${size}px">${headHtml}</div>
  <div class="lc-sub" data-measure data-role="sub" data-fg="#cfc8b8" data-bg="#14120e">${esc(spec.sub)}</div>
  <div class="lc-phones">${spec.shots.map((s, i) => `<div class="lc-phone p${i + 1}"><img src="${siteSrc(s)}" alt=""></div>`).join("")}</div>
  <div class="lc-brand" data-measure data-role="brand" data-fg="#f7f3e8" data-bg="#14120e">Forq · fleet list</div>
  <div class="lc-url" data-measure data-role="brand" data-fg="#9a9384" data-bg="#14120e">food-shopping-os.vercel.app</div>
  </div>`;
    return wrapHtml(body, ctx, spec);
  } else if (spec.type === "listicle_app") {
    bg = "#f4efe4";
    body = `
  <div class="slide paper">
  <div class="la-index" data-measure data-role="kicker" data-fg="#6b6355" data-bg="#f4efe4">${esc(spec.index)}</div>
  <img class="la-icon" src="${siteSrc(spec.icon)}" alt="">
  <div class="la-name" data-measure data-role="headline" data-fg="#17150f" data-bg="#f4efe4">${esc(spec.app_name)}</div>
  <div class="la-tag" data-measure data-role="sub" data-fg="#5a5346" data-bg="#f4efe4">${esc(spec.tagline)}</div>
  <div class="la-body" data-measure data-role="body" data-fg="#2a2721" data-bg="#f4efe4">${esc(spec.body)}</div>
  <div class="la-shots">${spec.shots.map((s) => `<div class="la-shot"><img src="${siteSrc(s)}" alt=""></div>`).join("")}</div>
  <div class="la-brand" data-measure data-role="brand" data-fg="#17150f" data-bg="#f4efe4">Forq · fleet list</div>
  <div class="la-note" data-measure data-role="brand" data-fg="#7a7264" data-bg="#f4efe4">free to try · no card</div>
  </div>`;
    return wrapHtml(body, ctx, spec);
  } else {
    throw new Error("unknown slide type: " + spec.type);
  }

  body = `<div class="slide${spec.type === "end" ? " end" : ""}" data-bg="${bg}">${body}</div>`;
  return wrapHtml(body, ctx, spec);
}

function wrapHtml(body, ctx, spec) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${esc(ctx.post.id)} slide ${ctx.index + 1}</title>
<style>${fontCss()}${baseCss()}</style>
</head><body>${body}</body></html>`;
}
