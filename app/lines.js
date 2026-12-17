import { BLOCK_START, codeBlockLines } from "./code-block.js";
import { setBlockType } from "./lists.js";

// Line editing works on blocks: a paragraph, heading, Monostyled block or list item is one line.
// shortcut: a block broken by Shift+Enter or "\n" still moves as one line; split on those if users ask.
export const LINE_SELECTOR = "h1,h2,h3,p,pre,blockquote,li,div";

export const ABOVE = -1;
export const BELOW = 1;
const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

// Lines move past their neighbour in the same list or at the top level; at an edge they stay.
export function moveLines(selected, direction) {
  const lines = withoutNestedLines(selected);
  if (lines.length === 0 || lines.some((line) => line.parentElement !== lines[0].parentElement)) return false;
  const neighbour = direction === ABOVE ? lines[0].previousElementSibling : lines.at(-1).nextElementSibling;
  if (!neighbour) return false;
  if (crossCodeBlockStart(lines, neighbour, direction)) return true;
  if (direction === ABOVE) lines.at(-1).after(neighbour);
  else lines[0].before(neighbour);
  return true;
}

// Two code blocks touching are kept apart by a block start, as if by a fence line, so code moved
// into the other block first steps over that fence and joins it.
function crossCodeBlockStart(lines, neighbour, direction) {
  const [edge, start] = direction === ABOVE ? [lines[0], lines[0]] : [lines.at(-1), neighbour];
  if (edge.tagName !== "PRE" || neighbour.tagName !== "PRE" || !start.hasAttribute(BLOCK_START)) return false;
  start.removeAttribute(BLOCK_START);
  const newStart = direction === ABOVE ? lines.at(-1).nextElementSibling : lines[0];
  if (newStart?.tagName === "PRE") newStart.setAttribute(BLOCK_START, "");
  return true;
}

// The copies go on the other side of the lines, so the selection stays on the lines and ends up
// where the duplicate belongs. Lines of different lists are copied beside their own neighbours.
export function duplicateLines(selected, direction) {
  for (const lines of groupByParent(withoutNestedLines(selected))) {
    const copies = lines.map((line) => line.cloneNode(true));
    if (direction === ABOVE) lines.at(-1).after(...copies);
    else lines[0].before(...copies);
    joinBlockAbove(direction === ABOVE ? copies[0] : lines[0]);
  }
}

function groupByParent(lines) {
  const groups = [];
  for (const line of lines) {
    if (groups.at(-1)?.[0].parentElement === line.parentElement) groups.at(-1).push(line);
    else groups.push([line]);
  }
  return groups;
}

// Nested items go along with the item they are in.
export function withoutNestedLines(lines) {
  return lines.filter((line) => !lines.some((other) => other !== line && other.contains(line)));
}

// A list item gets an empty item of the same list, a code line an empty code line of the same
// block; any other line gets a body line.
export function insertLine(line, direction) {
  const isItem = line.tagName === "LI";
  const blank = line.tagName === "PRE" ? line.cloneNode(false) : line.ownerDocument.createElement(isItem ? "li" : "p");
  blank.append(line.ownerDocument.createElement("br"));
  if (isItem && line.parentElement.classList.contains("checklist")) blank.setAttribute("data-checked", "false");
  insertBeside(line, blank, direction);
  return blank;
}

// The list goes too when its last item is removed, so no empty list is left behind.
export function removeLine(line) {
  const list = line.parentElement;
  line.remove();
  if (line.tagName === "LI" && list.children.length === 0) list.remove();
}

export function indentText(line) {
  line.prepend("\t");
}

export function outdentText(line) {
  const first = line.firstChild;
  if (first?.nodeType !== TEXT_NODE ||!first.textContent.startsWith("\t")) return false;
  first.textContent = first.textContent.slice(1);
  return true;
}

// A Monostyled block holds several lines, split by <br> or "\n"; Tab over a selection in it
// indents each of those the selection touches, as in VS Code. Inserting into the text nodes keeps
// the selection on the same text.
export function indentCodeLines(block, range) {
  for (const { node, offset } of codeLineStarts(block, range)) node.insertData(offset, "\t");
}

export function outdentCodeLines(block, range) {
  for (const { node, offset } of codeLineStarts(block, range)) if (node.data[offset] === "\t") node.deleteData(offset, 1);
}

// Where each line with text starts, last first so edits don't move the ones still to come. A
// selection that ends at the very start of a line leaves that line out.
function codeLineStarts(block, range) {
  const starts = [];
  let atLineStart = true;
  const walker = block.ownerDocument.createTreeWalker(block, 5);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeName === "BR") {
      atLineStart = true;
    } else if (node.nodeType === TEXT_NODE && node.length > 0) {
      [...node.data].forEach((character, index) => {
        if (index === 0 ? atLineStart : node.data[index - 1] === "\n") starts.push({ node, offset: index });
      });
      atLineStart = node.data.endsWith("\n");
    }
  }
  const touched = starts.filter((start, index) => {
    const next = starts[index + 1];
    const startsBeforeEnd = range.comparePoint(start.node, start.offset) <= 0 && !isPoint(start, range.endContainer, range.endOffset);
    const endsAfterStart = !next || (range.comparePoint(next.node, next.offset) >= 0 && !isPoint(next, range.startContainer, range.startOffset));
    return startsBeforeEnd && endsAfterStart;
  });
  return touched.reverse();
}

const isPoint = (point, node, offset) => point.node === node && point.offset === offset;

// A code block is also a run of Monostyled lines, so giving each of a block's code lines its own
// <pre> lets the line keys act on one code line instead of the whole block. A last break with
// nothing after it is Chrome's placeholder, not a line.
// shortcut: only breaks directly inside the <pre> count, one inside bold text stays; walk deeper if users ask.
export function splitCodeLines(block) {
  const isBreak = (node) => node.nodeName === "BR" || (node.nodeType === TEXT_NODE && node.data.includes("\n"));
  if (![...block.childNodes].some(isBreak)) return [block];
  const document = block.ownerDocument;
  const lines = [[]];
  for (const node of [...block.childNodes]) {
    if (!isBreak(node)) {
      lines.at(-1).push(node);
      continue;
    }
    const parts = node.nodeName === "BR" ? ["", ""] : node.data.split("\n");
    parts.forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines.at(-1).push(document.createTextNode(part));
    });
    node.remove();
  }
  if (lines.length > 1 && lines.at(-1).length === 0) lines.pop();

  const blocks = lines.map((nodes, index) => {
    const line = index === 0 ? block : block.cloneNode(false);
    if (index > 0) line.removeAttribute(BLOCK_START);
    line.replaceChildren(...(nodes.length > 0 ? nodes : [document.createElement("br")]));
    return line;
  });
  block.after(...blocks.slice(1));
  return blocks;
}

// Splits a code line at the caret: the text after it and the block's lines under it become body
// lines below. A code line left empty goes too. Returns the body line the caret moves to.
export function leaveCodeBlock(line, { node, offset }) {
  const lines = codeBlockLines(line);
  const linesBelow = lines.slice(lines.indexOf(line) + 1);

  const paragraph = line.ownerDocument.createElement("p");
  const firstAfterCaret = node.nodeType === TEXT_NODE ? splitTextAt(node, offset) : node.childNodes[offset];
  if (firstAfterCaret) {
    const textAfterCaret = line.ownerDocument.createRange();
    textAfterCaret.setStartBefore(firstAfterCaret);
    textAfterCaret.setEndAfter(line.lastChild);
    paragraph.append(textAfterCaret.extractContents());
  }
  if (!paragraph.textContent) paragraph.replaceChildren(line.ownerDocument.createElement("br"));
  line.after(paragraph);
  for (const below of linesBelow) setBlockType(below, "p");
  if (!line.textContent) line.remove();
  return paragraph;
}

// Text.splitText, which linkedom lacks.
function splitTextAt(text, offset) {
  const tail = text.ownerDocument.createTextNode(text.data.slice(offset));
  text.deleteData(offset, text.length - offset);
  text.after(tail);
  return tail;
}

// Where a text offset into a block, counting each break as one character, lands once the block
// is split into lines.
export function pointInCodeLines(lines, offset) {
  let remaining = offset;
  for (const line of lines) {
    const length = line.textContent.length;
    if (remaining <= length || line === lines.at(-1)) return textPoint(line, Math.min(remaining, length));
    remaining -= length + 1;
  }
  return null;
}

function textPoint(element, offset) {
  const walker = element.ownerDocument.createTreeWalker(element, 4);
  let remaining = offset;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (remaining <= node.length) return { node, offset: remaining };
    remaining -= node.length;
  }
  return { node: element, offset: 0 };
}

export function lineOf(root, node) {
  const line = (node.nodeType === TEXT_NODE ? node.parentElement : node).closest(LINE_SELECTOR);
  return line && line !== root && root.contains(line) ? line : null;
}

// A list item's own nested items are inside it, so going down skips them.
export function nextLine(root, line) {
  const lines = [...root.querySelectorAll(LINE_SELECTOR)];
  return lines.slice(lines.indexOf(line) + 1).find((other) => !line.contains(other)) ?? null;
}

export function previousLine(root, line) {
  const lines = [...root.querySelectorAll(LINE_SELECTOR)];
  return lines[lines.indexOf(line) - 1] ?? null;
}

// Triple-click and Shift+Down end a selection at the very start of the next line, which looks
// unselected, so copies and styles stop at the end of the line before it.
export function withoutNextLineStart(root, range) {
  const line = lineOf(root, range.endContainer);
  if (range.collapsed || !line || line.contains(range.startContainer)) return range;
  const head = range.cloneRange();
  head.setStart(line, 0);
  if (head.toString() !== "") return range;
  let boundary = line;
  while (boundary.parentElement !== root && !boundary.previousSibling) boundary = boundary.parentElement;
  const trimmed = range.cloneRange();
  trimmed.setEndBefore(boundary);
  return trimmed;
}

// For a range that becomes the live selection: between two blocks Chrome snaps its end back to
// the next line, so it has to sit inside the text. A copy needs the block end, to keep its line.
export function endingInsideText(range) {
  let last = range.endContainer.childNodes[range.endOffset - 1];
  if (!last) return range;
  while (last.lastChild) last = last.lastChild;
  const moved = range.cloneRange();
  if (last.nodeType === TEXT_NODE) moved.setEnd(last, last.length);
  else moved.setEndBefore(last);
  return moved;
}

const LINE_OR_LIST = `${LINE_SELECTOR},ul,ol`;
const isLineOrList = (node) => node.nodeType === ELEMENT_NODE && node.matches(LINE_OR_LIST);

// A line counts when its own text is in the range: a list item is left out when only items nested
// inside it are selected.
export function selectedLines(root, range) {
  const trimmed = withoutNextLineStart(root, range);
  return [...root.querySelectorAll(LINE_SELECTOR)].filter((line) => {
    if (!line.hasChildNodes()) return trimmed.intersectsNode(line);
    return [...line.childNodes].some((node) => !isLineOrList(node) && trimmed.intersectsNode(node));
  });
}

function insertBeside(line, added, direction) {
  if (direction === ABOVE) line.before(added);
  else line.after(added);
  joinBlockAbove(direction === ABOVE ? line : added);
}

// A line added beside a block's first line joins that block, so only the upper of the two starts it.
function joinBlockAbove(lower) {
  lower.removeAttribute(BLOCK_START);
}
