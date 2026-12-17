import "./dom.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseHtml } from "../app/model.js";
import {
  ABOVE, BELOW, duplicateLines, indentText, insertLine, leaveCodeBlock, lineOf, moveLines, nextLine, outdentText, pointInCodeLines, previousLine, removeLine, splitCodeLines,
} from "../app/lines.js";

const NOTE = "<h1>Title</h1><p>one</p><ul class=\"checklist\"><li data-checked=\"true\">a<ul><li>nested</li></ul></li><li data-checked=\"false\">b</li></ul><p>two</p>";
const note = (html = NOTE) => parseHtml(html).body;
const line = (body, text) => [...body.querySelectorAll("h1,p,li")].find((element) => element.firstChild.textContent === text);

test("a line moves past its neighbour and stays put at an edge", () => {
  const body = note();
  assert.equal(moveLines([line(body, "one")], ABOVE), true);
  assert.match(body.innerHTML, /^<p>one<\/p><h1>Title<\/h1>/);
  assert.equal(moveLines([line(body, "b")], BELOW), false);
  assert.equal(moveLines([line(body, "b")], ABOVE), true);
  assert.match(body.innerHTML, /<ul class="checklist"><li data-checked="false">b<\/li><li data-checked="true">a/);
});

test("a duplicate keeps the line's style, ticks and nested items", () => {
  const body = note();
  const original = line(body, "a");
  duplicateLines([original], BELOW);
  assert.equal(original.previousElementSibling.outerHTML, original.outerHTML);
  const title = line(body, "Title");
  duplicateLines([title], ABOVE);
  assert.equal(title, body.firstChild);
  assert.match(body.innerHTML, /^<h1>Title<\/h1><h1>Title<\/h1><p>one/);
});

test("selected lines are duplicated together, each list's items in their own list", () => {
  const body = note("<p>a</p><p>b</p><ul><li>c<ul><li>nested</li></ul></li><li>d</li></ul>");
  const lines = [line(body, "a"), line(body, "b"), line(body, "c"), line(body, "nested")];
  duplicateLines(lines, BELOW);
  const item = "<li>c<ul><li>nested</li></ul></li>";
  assert.equal(body.innerHTML, `<p>a</p><p>b</p><p>a</p><p>b</p><ul>${item}${item}<li>d</li></ul>`);
  assert.equal(body.children[2], lines[0]);
});

test("an item selected with its nested items moves with them", () => {
  const body = note("<ul><li>a<ul><li>nested</li></ul></li><li>b</li></ul>");
  assert.equal(moveLines([line(body, "a"), line(body, "nested")], BELOW), true);
  assert.equal(body.innerHTML, "<ul><li>b</li><li>a<ul><li>nested</li></ul></li></ul>");
});

test("an inserted line is an empty item in a list, unticked in a checklist, and a body line elsewhere", () => {
  const body = note();
  assert.equal(insertLine(line(body, "b"), ABOVE).outerHTML, '<li data-checked="false"><br></li>');
  assert.equal(insertLine(line(body, "Title"), BELOW).outerHTML, "<p><br></p>");
  assert.match(body.innerHTML, /^<h1>Title<\/h1><p><br><\/p><p>one<\/p>/);
});

test("removing a list's last item removes the list too", () => {
  const body = note("<p>x</p><ul><li>only</li></ul>");
  removeLine(line(body, "only"));
  assert.equal(body.innerHTML, "<p>x</p>");
});

test("indent adds a leading tab and outdent takes one off", () => {
  const body = note("<p>text</p>");
  indentText(line(body, "text"));
  assert.equal(body.innerHTML, "<p>\ttext</p>");
  assert.equal(outdentText(body.firstChild), true);
  assert.equal(outdentText(body.firstChild), false);
  assert.equal(body.innerHTML, "<p>text</p>");
});

test("the lines next to a list item skip its own nested items", () => {
  const body = note();
  assert.equal(nextLine(body, line(body, "a")), line(body, "b"));
  assert.equal(previousLine(body, line(body, "b")), line(body, "nested"));
  assert.equal(previousLine(body, line(body, "nested")), line(body, "a"));
  assert.equal(nextLine(body, line(body, "two")), null);
});

test("the line of a node is its block, never the note itself", () => {
  const body = note();
  assert.equal(lineOf(body, line(body, "one").firstChild), line(body, "one"));
  assert.equal(lineOf(body, body), null);
});

test("selected lines move together past the next neighbour", () => {
  const body = parseHtml("<p>a</p><p>b</p><p>c</p>").body;
  const [a, b] = body.children;
  assert.equal(moveLines([a, b], BELOW), true);
  assert.equal(body.innerHTML, "<p>c</p><p>a</p><p>b</p>");
  assert.equal(moveLines([a, b], BELOW), false);
  assert.equal(moveLines([], BELOW), false);
});

test("a code block's lines split into one Monostyled line each, keeping the language", () => {
  const body = note('<p>x</p><pre data-language="php">a<br>b\nc<br><br></pre><p>y</p>');
  const lines = splitCodeLines(body.querySelector("pre"));
  assert.equal(body.innerHTML, '<p>x</p><pre data-language="php">a</pre><pre data-language="php">b</pre>'
    + '<pre data-language="php">c</pre><pre data-language="php"><br></pre><p>y</p>');
  assert.equal(lines.length, 4);
  assert.deepEqual(splitCodeLines(lines[0]), [lines[0]]);
});

test("an offset counting breaks lands on the same text once the code lines are split", () => {
  const lines = splitCodeLines(note("<pre>ab<br><br>cd</pre>").querySelector("pre"));
  assert.deepEqual(pointInCodeLines(lines, 1), { node: lines[0].firstChild, offset: 1 });
  assert.deepEqual(pointInCodeLines(lines, 3), { node: lines[1], offset: 0 });
  assert.deepEqual(pointInCodeLines(lines, 6), { node: lines[2].firstChild, offset: 2 });
});

test("an inserted line in code is an empty code line of the same block", () => {
  const body = note('<pre data-language="php">a</pre>');
  assert.equal(insertLine(body.querySelector("pre"), BELOW).outerHTML, '<pre data-language="php"><br></pre>');
});

const codeBlocks = (body) => [...body.querySelectorAll("pre")].map((pre) => `${pre.hasAttribute("data-block-start") ? "|" : ""}${pre.textContent}`).join(" ");

test("code moved into a touching block steps over the block start first, then moves", () => {
  const body = note('<pre>a1</pre><pre>a2</pre><pre data-block-start="">b1</pre><pre>b2</pre>');
  const [, a2, b1] = body.querySelectorAll("pre");
  assert.equal(moveLines([b1], ABOVE), true);
  assert.equal(codeBlocks(body), "a1 a2 b1 |b2");
  assert.equal(moveLines([b1], BELOW), true);
  assert.equal(codeBlocks(body), "a1 a2 |b1 b2");
  assert.equal(moveLines([a2], BELOW), true);
  assert.equal(codeBlocks(body), "a1 |a2 b1 b2");
});

test("a copy of a block's first line, or a line inserted above it, starts the block in its place", () => {
  const body = note('<pre>a</pre><pre data-block-start="">b</pre>');
  duplicateLines([body.querySelectorAll("pre")[1]], ABOVE);
  assert.equal(codeBlocks(body), "a |b b");
  insertLine(body.querySelectorAll("pre")[1], ABOVE);
  assert.equal(codeBlocks(body), "a | b b");
  duplicateLines([body.querySelectorAll("pre")[1]], BELOW);
  assert.equal(codeBlocks(body), "a |  b b");
});

test("only the first of a block's split code lines starts the block", () => {
  const body = note('<pre>a</pre><pre data-block-start="">b<br>c</pre>');
  splitCodeLines(body.querySelectorAll("pre")[1]);
  assert.equal(codeBlocks(body), "a |b c");
});

test("leaving code takes the text after the caret and the code lines under it out as body lines", () => {
  const body = note('<pre data-language="php">a1</pre><pre data-language="php">a2tail</pre><pre data-language="php">a3</pre><pre data-block-start="">b</pre>');
  const line = body.querySelectorAll("pre")[1];
  const paragraph = leaveCodeBlock(line, { node: line.firstChild, offset: 2 });
  assert.equal(body.innerHTML, '<pre data-language="php">a1</pre><pre data-language="php">a2</pre><p>tail</p><p>a3</p><pre data-block-start="">b</pre>');
  assert.equal(paragraph.textContent, "tail");
});

test("leaving code at a line's end adds an empty body line, and an emptied code line goes", () => {
  const body = note("<pre>a</pre><p>after</p>");
  leaveCodeBlock(body.firstChild, { node: body.firstChild.firstChild, offset: 1 });
  assert.equal(body.innerHTML, "<pre>a</pre><p><br></p><p>after</p>");
  leaveCodeBlock(body.firstChild, { node: body.firstChild, offset: 0 });
  assert.equal(body.innerHTML, "<p>a</p><p><br></p><p>after</p>");
});
