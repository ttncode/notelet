import { test } from "node:test";
import assert from "node:assert/strict";
import { isStraightQuote, retypedRun, smartQuote } from "../app/typography.js";

// Types each character of text after before, as the editor does, and returns what the line shows.
function typeText(text, before = "") {
  let shown = before;
  let previous = null;
  for (const character of text) {
    shown += character;
    const change = retypedRun(shown, previous);
    if (change) shown = shown.slice(0, -change.length) + change.text;
    previous = change ? change.substitution : null;
  }
  return shown;
}

test("arrows, the ellipsis and the em dash appear as they are typed, without a space", () => {
  assert.equal(typeText("->", "C2 "), "C2 →");
  assert.equal(typeText("->", "C2"), "C2→");
  assert.equal(typeText("<-"), "←");
  assert.equal(typeText("<->"), "↔");
  assert.equal(typeText("-->"), "⟶");
  assert.equal(typeText("<--"), "⟵");
  assert.equal(typeText("==>"), "⇒");
  assert.equal(typeText("<=="), "⇐");
  assert.equal(typeText("===>"), "⟹");
  assert.equal(typeText("<==="), "⟸");
  assert.equal(typeText("<=>"), "⇔");
  assert.equal(typeText("<==>"), "⟺");
  assert.equal(typeText("<-->"), "⟷");
  assert.equal(typeText("!="), "≠");
  assert.equal(typeText("<="), "≤");
  assert.equal(typeText(">="), "≥");
  assert.equal(typeText("=>"), "≥");
  assert.equal(typeText("..."), "…");
  assert.equal(typeText("--"), "—");
  assert.equal(typeText("a->b -- c"), "a→b — c");
});

test("the substitution reports what was typed, so the next character can extend it", () => {
  assert.deepEqual(retypedRun("A ->", null), { length: 2, text: "→", substitution: { typed: "->", replacement: "→" } });
  assert.deepEqual(retypedRun("A —>", { typed: "--", replacement: "—" }), { length: 2, text: "⟶", substitution: { typed: "-->", replacement: "⟶" } });
});

test("longer runs of the same characters go back to what was typed", () => {
  for (const text of ["--->", "<--->", "<===>", "<<=>", "....", "---", "<---", "====>", "<====", ">=>", "<<=", "!!=", "!=="]) assert.equal(typeText(text), text, text);
});

test("letters and spaces leave the text as it is", () => {
  assert.equal(retypedRun("plain", null), null);
  assert.equal(retypedRun("→ ", { typed: "->", replacement: "→" }), null);
});

test("a quote opens at a line start or after a space or bracket, and closes elsewhere", () => {
  assert.equal(smartQuote('"', undefined), "“");
  assert.equal(smartQuote('"', " "), "“");
  assert.equal(smartQuote('"', "("), "“");
  assert.equal(smartQuote('"', "d"), "”");
  assert.equal(smartQuote("'", "n"), "’");
  assert.equal(smartQuote("'", " "), "‘");
});

test("only the two straight quotes are smart-quoted", () => {
  assert.equal(isStraightQuote('"'), true);
  assert.equal(isStraightQuote("'"), true);
  assert.equal(isStraightQuote("`"), false);
});
