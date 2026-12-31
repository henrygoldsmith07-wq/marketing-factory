#!/usr/bin/env node
/**
 * Screenshots — captures the dashboard views with headless Chrome (Playwright).
 * Usage: node scripts/screenshots.mjs [outDir]
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SITE, fileUrl } from "../pipeline/lib/util.mjs";

const outDir = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, "docs", "screenshots");
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, locale: "en-GB" });
const page = await ctx.newPage();
await page.goto(fileUrl(path.join(SITE, "index.html")), { waitUntil: "load" });
await page.evaluate(async () => {
  await document.fonts.ready;
  await Promise.all([...document.images].map((img) => (img.complete && img.naturalWidth ? true : new Promise((r) => { img.onload = r; img.onerror = r; }))));
});
await page.waitForTimeout(400);

async function shot(name, fullPage = true) {
  await page.screenshot({ path: path.join(outDir, name + ".png"), fullPage });
  console.log("shot", name);
}
async function go(view) {
  await page.click(`.tab[data-view="${view}"]`);
  await page.waitForTimeout(350);
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((img) => (img.complete && img.naturalWidth ? true : new Promise((r) => { img.onload = r; img.onerror = r; }))));
  });
  await page.waitForTimeout(250);
}

await shot("01-board");
await go("overview");
await shot("02-overview");
await go("research");
await shot("03-research");
await go("studio");
await shot("04-studio");
await go("calendar");
await shot("05-calendar");

await go("board");
await page.click('.card[data-post="forq-002"]');
await page.waitForTimeout(350);
await shot("06-post-detail", false);
await page.click("#drawer-close");

await page.click("#post-all");
await page.waitForTimeout(250);
await shot("07-post-gate", false);
await page.click("#pop-close");

await page.click("#theme-toggle");
await page.waitForTimeout(350);
await shot("08-board-dark");
await go("research");
await shot("09-research-dark");
await page.click("#theme-toggle");

await browser.close();
