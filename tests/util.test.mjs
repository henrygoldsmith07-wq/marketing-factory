import test from "node:test";
import assert from "node:assert/strict";
import { wordCount, norm, overlapCount, median, londonIso, londonDateStr, slotLabel, addDays, contrastRatio, seededShuffle } from "../pipeline/lib/util.mjs";

test("wordCount ignores currency symbols and punctuation", () => {
  assert.equal(wordCount("7 dinners for about £27.30"), 5);
  assert.equal(wordCount("POV: 6pm and dinner is planned"), 6);
  assert.equal(wordCount(""), 0);
});

test("norm lowercases and strips punctuation", () => {
  assert.equal(norm("Hello, World! 2026"), "hello world 2026");
});

test("overlapCount finds shared 5-word runs", () => {
  const a = "nine apps to download before 2027 right now";
  assert.equal(overlapCount(a, "Nine apps to download before 2027", 5), 2);
  assert.equal(overlapCount(a, "a completely different sentence here", 5), 0);
});

test("median handles odd, even and empty input", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
  assert.equal(median([5, "x", null, 1]), 3);
});

test("London wall-clock time maps to UTC across GMT and BST", () => {
  assert.equal(londonIso("2026-12-29", "12:30"), "2026-12-29T12:30:00.000Z");
  assert.equal(londonIso("2026-07-01", "12:30"), "2026-07-01T11:30:00.000Z");
});

test("slot labels read in London time", () => {
  assert.equal(slotLabel("2026-12-29T12:30:00.000Z"), "Tue 29 Dec · 12:30");
  assert.equal(slotLabel("2026-07-01T11:30:00.000Z"), "Wed 1 Jul · 12:30");
  assert.equal(slotLabel("2026-12-29T18:00:00.000Z"), "Tue 29 Dec · 18:00");
});

test("date helpers keep calendar dates stable", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(londonDateStr(new Date("2026-12-29T23:30:00.000Z")), "2026-12-29");
  assert.equal(londonDateStr(new Date("2026-12-30T00:30:00.000Z")), "2026-12-30");
});

test("contrast ratio matches WCAG extremes", () => {
  assert.ok(Math.abs(contrastRatio("#000000", "#ffffff") - 21) < 0.01);
  assert.ok(Math.abs(contrastRatio("#ffffff", "#ffffff") - 1) < 0.01);
});

test("seeded shuffle is deterministic and keeps every item", () => {
  const a = seededShuffle([1, 2, 3, 4, 5, 6], "forq-001");
  const b = seededShuffle([1, 2, 3, 4, 5, 6], "forq-001");
  assert.deepEqual(a, b);
  assert.deepEqual([...a].sort(), [1, 2, 3, 4, 5, 6]);
});
