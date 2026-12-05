import { wordAt } from "./case.js";
import { findMatches, paint, toRange } from "./find.js";
import { LINE_SELECTOR } from "./lines.js";

const TEXT_NODE = 3;
const LOW_SURROGATE = /[\uDC00-\uDFFF]/;
const HIGHLIGHT = "match-selection";

/**
 * VS Code's Ctrl+D and Ctrl+Shift+L in a webview that keeps one selection: the selected matches
 * are ranges painted over the text, the last one is the real selection, and typing, Backspace,
 * Delete, paste and ← → act on them all. Any other selection change ends them.
 */
export function createMatchSelection(root) {
  let ranges = [];
  const carets = document.createElement("div");
  carets.className = "match-carets";
  document.body.append(carets);

  const isActive = () => ranges.length > 1;
  const primary = () => ranges.at(-1);

  // The first press on a caret selects its word; with text selected it adds the next match.
  function selectNext() {
    const current = currentSelection(root);
    if (!current) return;
    if (!isPrimary(current)) {
      const start = current.collapsed ? wordRange(current) : current;
      if (!start) return;
      ranges = [start];
      if (current.collapsed) return show();
    }
    const next = nextMatch();
    if (next) ranges.push(next);
    show();
  }

  function selectAll() {
    const current = currentSelection(root);
    const selected = current?.collapsed ? wordRange(current) : current;
    if (!selected) return;
    const others = matchesOf(selected.toString()).filter((match) => !overlaps(match, selected));
    ranges = [...others, selected];
    show();
  }

  // The first match after the last one added that is not selected yet, from the top when none is left below.
  function nextMatch() {
    const free = matchesOf(ranges[0].toString()).filter((match) => !ranges.some((range) => overlaps(match, range)));
    return free.find((match) => match.compareBoundaryPoints(Range.END_TO_START, primary()) >= 0) ?? free[0] ?? null;
  }

  // Exact text, so a match picked for "Plan" never rewrites "plan".
  const matchesOf = (text) => findMatches(root, text).map(toRange).filter((match) => match.toString() === text);

  const isPrimary = (range) => Boolean(primary()) && sameRange(range, primary());

  function insert(text) {
    for (const range of ranges) replaceWithText(range, text);
    show();
  }

  function deleteCharacter(direction) {
    for (const range of ranges) {
      if (range.collapsed) removeCharacterBeside(range, direction);
      else range.deleteContents();
    }
    show();
  }

  // A selection collapses to the side moved to; carets that meet become one.
  function moveCarets(direction) {
    for (const range of ranges) {
      if (range.collapsed) moveCaret(root, range, direction);
      else range.collapse(direction < 0);
    }
    ranges = ranges.filter((range, index) => !ranges.slice(index + 1).some((later) => sameRange(range, later)));
    show();
  }

  function show() {
    const selection = document.getSelection();
    selection.removeAllRanges();
    selection.addRange(primary().cloneRange());
    primary().startContainer.parentElement?.scrollIntoView({ block: "nearest" });
    repaint();
  }

  function repaint() {
    const others = ranges.slice(0, -1);
    paint(HIGHLIGHT, others.filter((range) => !range.collapsed));
    carets.replaceChildren(...others.filter((range) => range.collapsed).map(caretMark).filter(Boolean));
  }

  function end() {
    if (ranges.length === 0) return;
    ranges = [];
    paint(HIGHLIGHT, []);
    carets.replaceChildren();
  }

  document.addEventListener("selectionchange", () => {
    const current = currentSelection(root);
    if (ranges.length > 0 && !(current && isPrimary(current))) end();
  });
  addEventListener("scroll", () => isActive() && repaint(), true);
  addEventListener("resize", () => isActive() && repaint());

  return { selectNext, selectAll, isActive, insert, deleteCharacter, moveCarets, end };
}

function currentSelection(root) {
  const selection = document.getSelection();
  if (!selection.rangeCount || !root.contains(selection.anchorNode)) return null;
  return selection.getRangeAt(0).cloneRange();
}

function wordRange(caret) {
  const { startContainer: node, startOffset: offset } = caret;
  if (node.nodeType !== TEXT_NODE) return null;
  const [start, end] = wordAt(node.data, offset);
  if (start === end) return null;
  const word = document.createRange();
  word.setStart(node, start);
  word.setEnd(node, end);
  return word;
}

const sameRange = (a, b) => a.compareBoundaryPoints(Range.START_TO_START, b) === 0 && a.compareBoundaryPoints(Range.END_TO_END, b) === 0;

const overlaps = (a, b) => a.compareBoundaryPoints(Range.START_TO_END, b) > 0 && a.compareBoundaryPoints(Range.END_TO_START, b) < 0;

function replaceWithText(range, text) {
  range.deleteContents();
  let node = range.startContainer;
  let offset = range.startOffset;
  if (node.nodeType !== TEXT_NODE) {
    node = document.createTextNode("");
    range.insertNode(node);
    offset = 0;
  }
  node.insertData(offset, text);
  range.setStart(node, offset + text.length);
  range.collapse(true);
}

// shortcut: a caret at the edge of its text node (line start, bold edge) deletes nothing; walk nodes if users ask.
function removeCharacterBeside(range, direction) {
  const { startContainer: node, startOffset: offset } = range;
  if (node.nodeType !== TEXT_NODE) return;
  let at = direction < 0 ? offset - 1 : offset;
  if (at < 0 || at >= node.data.length) return;
  let length = 1;
  if (direction < 0 && at > 0 && LOW_SURROGATE.test(node.data[at])) at -= 1;
  if (LOW_SURROGATE.test(node.data[at + 1] ?? "")) length = 2;
  node.deleteData(at, length);
}

// One character along the text; past a node's edge it goes on in the next text node, a character in
// when that node is on the same line, or to the next line's edge.
// shortcut: steps UTF-16 units, so an emoji takes two presses; step by code point if users ask.
function moveCaret(root, range, direction) {
  const { startContainer: node, startOffset: offset } = range;
  if (node.nodeType !== TEXT_NODE) return;
  const target = offset + direction;
  const next = target >= 0 && target <= node.data.length ? null : adjacentTextNode(root, node, direction);
  if (next) {
    const sameLine = next.parentElement.closest(LINE_SELECTOR) === node.parentElement.closest(LINE_SELECTOR);
    const edge = direction < 0 ? next.data.length : 0;
    range.setStart(next, sameLine ? Math.min(Math.max(edge + direction, 0), next.data.length) : edge);
  } else if (target >= 0 && target <= node.data.length) range.setStart(node, target);
  range.collapse(true);
}

function adjacentTextNode(root, node, direction) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  walker.currentNode = node;
  return direction < 0 ? walker.previousNode() : walker.nextNode();
}

function caretMark(range) {
  const box = range.getClientRects()[0] ?? range.getBoundingClientRect();
  if (box.height === 0) return null;
  const mark = document.createElement("span");
  mark.className = "match-caret";
  Object.assign(mark.style, { left: `${box.left}px`, top: `${box.top}px`, height: `${box.height}px` });
  return mark;
}
