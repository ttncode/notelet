import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDayMonth, formatEditedDate, formatRowDate } from "../app/format.js";

const NOW = new Date(2026, 9, 8, 22, 30).getTime();

test("a note edited today shows a 24-hour time; older notes show day/month/year", () => {
  assert.equal(formatRowDate(new Date(2026, 9, 8, 13, 12).getTime(), NOW), "13:12");
  assert.equal(formatRowDate(new Date(2026, 8, 30, 9, 0).getTime(), NOW), "30/09/2026");
});

test("row dates pad single digits, and a broken date does not stop the list", () => {
  assert.equal(formatRowDate(new Date(2026, 9, 8, 7, 5).getTime(), NOW), "07:05");
  assert.equal(formatRowDate(new Date(2025, 0, 2).getTime(), NOW), "02/01/2025");
  assert.doesNotThrow(() => formatRowDate(1e300, NOW));
});

test("the note's edited date is long and 24-hour", () => {
  assert.equal(formatEditedDate(new Date(2026, 9, 8, 13, 12).getTime()), "8 October 2026 at 13:12");
});

test("sprint dates show as day/month", () => {
  assert.equal(formatDayMonth(Date.UTC(2026, 8, 28)), "28/09");
});
