import { nextCase, wordAt } from "./case.js";
import { clipboardHtml, clipboardText, selectedContent } from "./clipboard.js";
import { codeBlockLines, fenceLanguage, separateCodeBlock, setLanguage, unifyCodeLanguages } from "./code-block.js";
import { refreshCodeColours } from "./code-highlight.js";
import { createCodeToolbar } from "./code-toolbar.js";
import { History } from "./history.js";
import { isModifierOnly, matchHotkey } from "./hotkeys.js";
import {
  ABOVE, BELOW, duplicateLines, endingInsideText, indentCodeLines, indentText, insertLine, leaveCodeBlock, lineOf, moveLines, nextLine, outdentCodeLines, outdentText, previousLine, removeLine,
  pointInCodeLines, selectedLines, splitCodeLines, withoutNestedLines, withoutNextLineStart,
} from "./lines.js";
import {
  blockTagForShortcut, checkboxForShortcut, clearItemState, itemCreatedBySplit, liftListOutOfParagraph, listKindForShortcut,
  removeLeadingText, setBlockType, splitParagraphsIntoItems,
} from "./lists.js";
import { createMatchSelection } from "./match-selection.js";
import { EMPTY_NOTE_HTML } from "./model.js";
import { popCheck } from "./motion.js";
import { linkableUrl, normalizeLineBreaks, plainTextToHtml, sanitizeHtml, sanitizePastedHtml } from "./sanitize.js";
import {
  caretBlock, caretElement, caretOffset, isCaretAtEndOf, placeCaret, placeCaretAfter, placeCaretAtEnd, placeCaretAtStart, restoreSelection, saveSelection, setCaretOffset,
} from "./selection.js";
import { isStraightQuote, retypedRun, smartQuote } from "./typography.js";

const TYPING_PAUSE_MS = 1000;
const IME_PROCESS_KEYCODE = 229;
const URL_BEFORE_CARET = /(https?:\/\/[^\s<>"]+)$/;
const HEADING_TAGS = new Set(["H1", "H2", "H3"]);
const BLOCK_ACTIONS = { title: "h1", heading: "h2", subheading: "h3", body: "p", monostyled: "pre", quote: "blockquote" };
const TEXT_LINES = "h1,h2,h3,p,pre,blockquote,li";
// Where typed text stays exactly as typed.
const LITERAL_TEXT = "pre, a";
const INLINE_ACTIONS = { bold: "bold", italic: "italic", underline: "underline", strikethrough: "strikeThrough" };
const LIST_ACTIONS = new Set(["bulleted", "dashed", "numbered", "checklist"]);
const LINE_DIRECTIONS = {
  moveLineUp: ABOVE, moveLineDown: BELOW, duplicateLineUp: ABOVE, duplicateLineDown: BELOW, insertLineAbove: ABOVE, insertLineBelow: BELOW,
};
const INDENT_ACTIONS = { indentLine: "indent", outdentLine: "outdent" };
const SCROLL_DIRECTIONS = { scrollUp: -1, scrollDown: 1 };
const LINE_ACTIONS = new Set([...Object.keys(LINE_DIRECTIONS), ...Object.keys(INDENT_ACTIONS), "selectLine"]);
const EDITOR_ACTIONS = new Set([
  ...Object.keys(BLOCK_ACTIONS), ...Object.keys(INLINE_ACTIONS), ...LIST_ACTIONS, ...Object.keys(LINE_DIRECTIONS), ...Object.keys(INDENT_ACTIONS),
  "toggleCheck", "selectLine", "changeCase", "undo", "redo", "selectNextMatch", "selectAllMatches",
]);
const PASTE_INPUT_TYPES = new Set(["insertFromPaste", "insertFromPasteAsQuotation", "insertFromDrop"]);
const BURST_KINDS = new Set(["type", "delete"]);
const CHECKLIST_ITEM = "ul.checklist > li";
const LIST_READY_TAGS = new Set(["P", "DIV", "LI"]);

export class NoteEditor {
  #element;
  #isMac;
  #onChange;
  #history = new History();
  #lastInput = { at: 0, kind: "" };
  #savedRange = null;
  #itemBeforeEnter = null;
  #emptyHtml = EMPTY_NOTE_HTML;
  #codeToolbar;
  #matches;
  #lastSubstitution = null;

  constructor({ element, isMac, onChange }) {
    this.#element = element;
    this.#isMac = isMac;
    this.#onChange = onChange;
    this.#matches = createMatchSelection(element);
    this.#codeToolbar = createCodeToolbar({ editorElement: element, onPickLanguage: (block, language) => this.#setCodeLanguage(block, language) });
    document.execCommand("defaultParagraphSeparator", false, "p");
    this.#listen();
  }

  // emptyHtml is what the text falls back to when everything is deleted: a title line for a
  // note, a body line under a tracker.
  load(html, { emptyHtml = EMPTY_NOTE_HTML } = {}) {
    this.#emptyHtml = emptyHtml;
    this.#matches.end();
    this.#element.innerHTML = html;
    this.#history.clear();
    this.#lastInput = { at: 0, kind: "" };
    this.#savedRange = null;
    this.#codeToolbar.update();
    refreshCodeColours(this.#element);
  }

  // Text merged from another window replaces what is shown; the caret stays in the paragraph it
  // was in, at the same place, and Undo goes back to the text before the merge.
  showMerged(html) {
    if (this.#element.innerHTML === html) return;
    const hadFocus = this.isFocused();
    const block = topBlockAtCaret(this.#element);
    const caret = block ? { html: block.outerHTML, index: [...this.#element.children].indexOf(block), offset: caretOffset(block) } : null;
    this.#checkpoint();
    this.#matches.end();
    this.#element.innerHTML = html;
    this.#savedRange = null;
    refreshCodeColours(this.#element);
    if (!hadFocus || !caret) return;
    const blocks = [...this.#element.children];
    const distance = (candidate) => Math.abs(blocks.indexOf(candidate) - caret.index);
    const nearest = (best, candidate) => (best === null || distance(candidate) < distance(best) ? candidate : best);
    const target = blocks.filter((candidate) => candidate.outerHTML === caret.html).reduce(nearest, null) ?? blocks[Math.min(caret.index, blocks.length - 1)];
    setCaretOffset(target ?? this.#element, caret.offset);
  }

  setReadOnly(readOnly) {
    this.#element.contentEditable = String(!readOnly);
    this.#codeToolbar.update();
  }

  isFocused() {
    return this.#element.contains(document.activeElement);
  }

  // Back to where the caret last was in this note, or to the end of its last line.
  focus() {
    this.#element.focus();
    if (!this.#savedRange) {
      const blocks = this.#element.querySelectorAll(TEXT_LINES);
      placeCaretAtEnd(blocks[blocks.length - 1] ?? this.#element);
      return;
    }
    document.getSelection().removeAllRanges();
    document.getSelection().addRange(this.#savedRange);
  }

  // A new note's empty title line is where typing starts.
  focusStart() {
    this.#element.focus();
    const blocks = [...this.#element.querySelectorAll(TEXT_LINES)];
    const firstEmpty = blocks.find((block) => block.textContent === "");
    placeCaretAtStart(firstEmpty ?? this.#element.firstElementChild ?? this.#element);
  }

  run(action) {
    if (!this.#element.isContentEditable) return;
    if (action === "undo") return this.#undo();
    if (action === "redo") return this.#redo();
    this.#restoreSelection();
    if (LINE_ACTIONS.has(action)) this.#splitCodeAtSelection();
    if (action === "selectLine") {
      this.#selectLine();
      this.#scrollToCaret();
      return;
    }
    if (action === "selectNextMatch") return this.#matches.selectNext();
    if (action === "selectAllMatches") return this.#matches.selectAll();
    this.#checkpoint();
    this.#apply(action);
    this.#changed();
    if (LINE_ACTIONS.has(action)) this.#scrollToCaret();
  }

  #apply(action) {
    if (Object.hasOwn(BLOCK_ACTIONS, action)) return this.#setBlock(BLOCK_ACTIONS[action]);
    if (Object.hasOwn(INLINE_ACTIONS, action)) return document.execCommand(INLINE_ACTIONS[action]);
    if (LIST_ACTIONS.has(action)) return this.#keepCaretInBlock(() => this.#toggleList(action));
    if (Object.hasOwn(LINE_DIRECTIONS, action)) return this.#editLine(action, LINE_DIRECTIONS[action]);
    if (Object.hasOwn(INDENT_ACTIONS, action)) return this.#indentLine(INDENT_ACTIONS[action]);
    if (action === "toggleCheck") return this.#toggleSelectedChecks();
    if (action === "changeCase") return this.#changeCase();
    throw new Error(`Unknown editor action: ${action}`);
  }

  #editLine(action, direction) {
    if (action.startsWith("moveLine")) return this.#moveSelectedLines(direction);
    if (action.startsWith("duplicateLine")) return duplicateLines(this.#selectedLines(), direction);
    const line = caretBlock(this.#element);
    if (line) placeCaretAtStart(insertLine(line, direction));
  }

  #moveSelectedLines(direction) {
    const saved = saveSelection();
    if (moveLines(this.#selectedLines(), direction)) restoreSelection(saved);
  }

  // The lines under the selection, or the caret's line.
  #selectedLines() {
    const selection = document.getSelection();
    if (!selection.rangeCount || !this.#element.contains(selection.anchorNode)) return [];
    const lines = selection.isCollapsed ? [] : selectedLines(this.#element, selection.getRangeAt(0));
    if (lines.length > 0) return lines;
    const line = caretBlock(this.#element);
    return line ? [line] : [];
  }

  // In a list this nests the item like Tab; elsewhere it adds or removes a leading tab.
  #indentLine(command) {
    const lines = this.#selectedLines();
    const listLines = lines.filter((line) => line.closest("li"));
    this.#indentTextLines(command, lines.filter((line) => !listLines.includes(line)));
    if (listLines.length === 0) return;
    if (listLines.length === lines.length) document.execCommand(command);
    else this.#runOnEachLine(command, withoutNestedLines(listLines));
    this.#matchNestedListKind();
  }

  #indentTextLines(command, lines) {
    const selection = document.getSelection();
    if (lines.length > 1 || !selection.isCollapsed) {
      const range = selection.getRangeAt(0);
      const shiftCode = command === "indent" ? indentCodeLines : outdentCodeLines;
      const shiftText = command === "indent" ? indentText : outdentText;
      for (const line of lines) {
        if (line.tagName === "PRE") shiftCode(line, range);
        else shiftText(line);
      }
      return;
    }
    const [line] = lines;
    if (!line) return;
    const offset = caretOffset(line);
    if (command === "indent") {
      indentText(line);
      setCaretOffset(line, offset + 1);
    } else if (outdentText(line)) {
      setCaretOffset(line, Math.max(0, offset - 1));
    }
  }

  // Chrome treats list and body lines under one selection differently, so each line gets its own
  // command. It also makes new text nodes, so the selection is put back by its place in the line.
  // Returns the line that came out of each.
  #runOnEachLine(command, lines) {
    const { anchorNode, anchorOffset, focusNode, focusOffset } = document.getSelection();
    const ends = [[anchorNode, anchorOffset], [focusNode, focusOffset]].map(([node, offset]) => {
      const line = lineOf(this.#element, node);
      return { line, textOffset: line ? textOffsetIn(line, node, offset) : 0 };
    });
    const replaced = new Map();
    for (const line of lines) {
      document.getSelection().selectAllChildren(line);
      document.execCommand(command);
      replaced.set(line, caretBlock(this.#element) ?? line);
    }
    const [anchor, focus] = ends.map(({ line, textOffset }) => {
      const current = replaced.get(line) ?? line;
      return current?.isConnected ? pointInCodeLines([current], textOffset) : null;
    });
    if (anchor && focus) document.getSelection().setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
    return [...replaced.values()];
  }

  // Changes the selected text, or the word at the caret, and keeps the selection or caret.
  // shortcut: a word split by formatting (half bold) only changes its part at the caret; walk nodes if users ask.
  #changeCase() {
    const selection = document.getSelection();
    if (!selection.rangeCount || !this.#element.contains(selection.anchorNode)) return;
    const range = selection.getRangeAt(0).cloneRange();
    let caretInWord = null;
    if (selection.isCollapsed) {
      const { startContainer: node, startOffset: offset } = range;
      if (node.nodeType !== Node.TEXT_NODE) return;
      const [start, end] = wordAt(node.data, offset);
      range.setStart(node, start);
      range.setEnd(node, end);
      caretInWord = offset - start;
    }
    const pieces = splitSelectedText(range);
    if (!pieces.length) return;
    const change = nextCase(pieces.map((piece) => piece.data).join(""));
    let before = "";
    for (const piece of pieces) {
      const original = piece.data;
      piece.data = change(original, before);
      before = [...original].at(-1);
    }
    if (caretInWord !== null) {
      placeCaret(pieces[0], Math.min(caretInWord, pieces[0].length));
      return;
    }
    const changed = document.createRange();
    changed.setStart(pieces[0], 0);
    changed.setEnd(pieces.at(-1), pieces.at(-1).length);
    selection.removeAllRanges();
    selection.addRange(changed);
  }

  // Line keys act on one code line, so the Monostyled blocks the selection ends in are split into
  // one block per code line first; the selection is put back on the same text.
  #splitCodeAtSelection() {
    const selection = document.getSelection();
    if (!selection.rangeCount || !this.#element.contains(selection.anchorNode)) return;
    const ends = [[selection.anchorNode, selection.anchorOffset], [selection.focusNode, selection.focusOffset]].map(([node, offset]) => {
      const block = lineOf(this.#element, node);
      return block?.tagName === "PRE" ? { block, textOffset: textOffsetIn(block, node, offset) } : { node, offset };
    });
    const blocks = [...new Set(ends.map((end) => end.block).filter(Boolean))];
    if (blocks.length === 0) return;
    const linesOf = new Map(blocks.map((block) => [block, splitCodeLines(block)]));
    const [anchor, focus] = ends.map((end) => (end.block ? pointInCodeLines(linesOf.get(end.block), end.textOffset) : end));
    selection.setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
    // The split replaces the code's text nodes, and the colours are ranges on the old ones.
    refreshCodeColours(this.#element);
  }

  // Like VS Code's Ctrl+L: the first press selects the caret's line, each next one adds a line.
  #selectLine() {
    const selection = document.getSelection();
    if (!selection.rangeCount || !this.#element.contains(selection.anchorNode)) return;
    const range = selection.getRangeAt(0);
    const first = lineOf(this.#element, range.startContainer);
    const last = lineOf(this.#element, range.endContainer);
    if (!first || !last) return;
    const end = !selection.isCollapsed && isRangeEndAtEndOf(range, last) ? nextLine(this.#element, last) ?? last : last;
    const lines = document.createRange();
    lines.setStart(first, 0);
    lines.setEnd(end, end.childNodes.length);
    selection.removeAllRanges();
    selection.addRange(lines);
  }

  #listen() {
    const element = this.#element;
    element.addEventListener("keydown", (event) => this.#onKeydown(event));
    element.addEventListener("beforeinput", (event) => this.#onBeforeInput(event));
    element.addEventListener("input", (event) => this.#onInput(event));
    element.addEventListener("compositionstart", () => {
      this.#matches.end();
      this.#checkpoint();
    });
    element.addEventListener("compositionend", () => this.#changed());
    element.addEventListener("mousedown", (event) => this.#onMouseDown(event));
    element.addEventListener("click", (event) => this.#onClick(event));
    element.addEventListener("copy", (event) => this.#onCopy(event));
    element.addEventListener("cut", (event) => this.#onCut(event));
    element.addEventListener("paste", (event) => this.#onPaste(event));
    document.addEventListener("selectionchange", () => {
      this.#rememberSelection();
      this.#codeToolbar.update();
    });
  }

  #onKeydown(event) {
    if (event.isComposing || event.keyCode === IME_PROCESS_KEYCODE) return;
    const action = matchHotkey(event, this.#isMac);
    // Before the match check: scrolling keeps several selected matches.
    if (Object.hasOwn(SCROLL_DIRECTIONS, action ?? "")) {
      event.preventDefault();
      this.#scrollLine(SCROLL_DIRECTIONS[action]);
      return;
    }
    if (this.#matches.isActive() && this.#editMatches(event, action)) return;
    if (action && EDITOR_ACTIONS.has(action)) {
      event.preventDefault();
      this.run(action);
    } else if (event.key === "Enter" && !event.shiftKey) {
      this.#onEnter(event);
    } else if (event.key === "Tab") {
      this.#onTab(event);
    } else if ((event.key === "ArrowDown" || event.key === "Enter") && event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
      this.#leaveCodeBlock(event);
    } else if (event.key === " ") {
      this.#onSpace(event);
    } else if (isStraightQuote(event.key) && !event.ctrlKey && !event.metaKey) {
      this.#typeSmartQuote(event);
    }
  }

  #scrollLine(direction) {
    const lineHeight = parseFloat(getComputedStyle(this.#element).lineHeight);
    this.#element.closest(".editor-scroll").scrollBy({ top: direction * lineHeight });
  }

  // The browser scrolls to the caret for its own edits, not for ones made from script.
  #scrollToCaret() {
    const line = caretElement(this.#element);
    if (!line) return;
    const { focusNode, focusOffset } = document.getSelection();
    const range = document.createRange();
    range.setStart(focusNode, focusOffset);
    // A caret on an empty line, or after a line's last node, has no box of its own.
    const caret = range.getClientRects()[0] ?? line.getBoundingClientRect();
    const scroller = this.#element.closest(".editor-scroll");
    const view = scroller.getBoundingClientRect();
    if (caret.bottom > view.bottom) scroller.scrollBy({ top: caret.bottom - view.bottom });
    else if (caret.top < view.top) scroller.scrollBy({ top: caret.top - view.top });
  }

  // While several matches are selected, typing, Backspace and Delete change them all; any other key ends them.
  #editMatches(event, action) {
    if (isModifierOnly(event) || action === "selectNextMatch" || action === "selectAllMatches") return false;
    const isPlain = !event.ctrlKey && !event.metaKey && !event.altKey;
    // AltGr comes as Ctrl+Alt on Windows and types characters such as @ on many layouts.
    const typesText = event.getModifierState("AltGraph") || (!event.ctrlKey && !event.metaKey);
    const isCharacter = !action && typesText && [...event.key].length === 1;
    if (isCharacter) this.#editAllMatches(event, "insertText", () => this.#matches.insert(event.key));
    else if (isPlain && event.key === "Backspace") this.#editAllMatches(event, "deleteContentBackward", () => this.#matches.deleteCharacter(-1));
    else if (isPlain && event.key === "Delete") this.#editAllMatches(event, "deleteContentForward", () => this.#matches.deleteCharacter(1));
    else if (isPlain && !event.shiftKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      event.preventDefault();
      this.#matches.moveCarets(event.key === "ArrowLeft" ? -1 : 1);
    }
    else if (event.key === "Escape") {
      event.preventDefault();
      this.#matches.end();
    } else {
      this.#matches.end();
      return false;
    }
    return true;
  }

  #editAllMatches(event, inputType, edit) {
    event.preventDefault();
    this.#checkpointTyping(inputType);
    edit();
    this.#changed();
  }

  #onBeforeInput(event) {
    if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
      event.preventDefault();
      if (event.inputType === "historyUndo") this.#undo();
      else this.#redo();
      return;
    }
    this.#trimSelectionToLine();
    if (event.inputType === "insertParagraph") this.#itemBeforeEnter = caretElement(this.#element)?.closest(CHECKLIST_ITEM) ?? null;
    if (!event.isComposing) this.#checkpointTyping(event.inputType);
  }

  #onInput(event) {
    if (event.isComposing) return;
    if (PASTE_INPUT_TYPES.has(event.inputType)) this.#sanitizeInPlace();
    if (event.inputType === "insertParagraph") this.#uncheckNewItem();
    if (event.inputType === "insertText" && this.#startCodeBlockOnFence()) return;
    if (event.inputType === "insertText" && [...event.data].length === 1) this.#substituteWhileTyping();
    this.#ensureContent();
    this.#changed();
  }

  #onEnter(event) {
    this.#linkifyBeforeCaret();
    const block = caretBlock(this.#element);
    if (!block || this.#startCodeBlock(event, block) || this.#leaveQuote(event, block)) return;
    if (!HEADING_TAGS.has(block.tagName) || !isCaretAtEndOf(block)) return;
    event.preventDefault();
    this.#checkpoint();
    if (!document.getSelection().isCollapsed) document.execCommand("delete");
    const paragraph = document.createElement("p");
    paragraph.append(document.createElement("br"));
    (caretBlock(this.#element) ?? block).after(paragraph);
    placeCaretAtStart(paragraph);
    this.#changed();
  }

  // "```php" then Enter on a body line starts a Monostyled block, as in Markdown.
  #startCodeBlock(event, block) {
    const language = isBodyLine(block) ? fenceLanguage(block.textContent) : null;
    if (language === null) return false;
    event.preventDefault();
    this.#checkpoint();
    this.#replaceFence(block, language);
    this.#changed();
    return true;
  }

  // A bare "```" needs no Enter: it is a code block as soon as it is typed. The fence goes in
  // first so Ctrl+Z gives it back.
  #startCodeBlockOnFence() {
    const block = caretBlock(this.#element);
    if (!block || !isBodyLine(block) || block.textContent !== "```" || !isCaretAtEndOf(block)) return false;
    this.#checkpoint();
    this.#replaceFence(block, "");
    this.#changed();
    return true;
  }

  #replaceFence(block, language) {
    block.replaceChildren(document.createElement("br"));
    placeCaretAtStart(block);
    this.#retype([block], "pre");
    this.#labelCodeAtCaret(language);
  }

  // A fence starts a new block, so it never joins a block next to it.
  #labelCodeAtCaret(language) {
    const block = caretElement(this.#element)?.closest("pre");
    if (!block) return;
    separateCodeBlock(block);
    if (language) setLanguage(codeBlockLines(block), language);
  }

  #setCodeLanguage(block, language) {
    if (!block?.isConnected) return;
    this.#checkpoint();
    setLanguage(codeBlockLines(block), language);
    this.#changed();
    this.focus();
  }

  // As Enter on an empty list item leaves the list, Enter on an empty quote line goes back to body
  // text. Enter in code always adds a code line; Shift+Down leaves the block.
  #leaveQuote(event, block) {
    if (block.tagName !== "BLOCKQUOTE" || block.textContent !== "" || !isCaretAtEndOf(block)) return false;
    event.preventDefault();
    this.#checkpoint();
    this.#retype([block], "p");
    this.#changed();
    return true;
  }

  // Enter goes to the next code line; Shift+Down goes to a body line under the block instead,
  // taking the text after the caret and the code lines under it out of the block too.
  #leaveCodeBlock(event) {
    const selection = document.getSelection();
    if (!selection.isCollapsed || !caretElement(this.#element)?.closest("pre")) return;
    event.preventDefault();
    this.#checkpoint();
    this.#splitCodeAtSelection();
    const paragraph = leaveCodeBlock(caretBlock(this.#element), { node: selection.focusNode, offset: selection.focusOffset });
    placeCaretAtStart(paragraph);
    this.#changed();
  }

  #onTab(event) {
    event.preventDefault();
    this.#checkpoint();
    // Tab over a selection indents its lines, as in VS Code, instead of typing over it.
    if (caretElement(this.#element)?.closest("li") || !document.getSelection().isCollapsed) {
      this.#indentLine(event.shiftKey ? "outdent" : "indent");
    } else if (!event.shiftKey) {
      document.execCommand("insertText", false, "\t");
    }
    this.#changed();
  }

  #onSpace(event) {
    if (this.#applyLineShortcut(event)) return;
    const link = this.#linkifyBeforeCaret();
    if (!link) return;
    event.preventDefault();
    const space = document.createTextNode(" ");
    document.getSelection().getRangeAt(0).insertNode(space);
    placeCaret(space, 1);
    this.#changed();
  }

  // Notes turns "- ", "* ", "1. " at the start of a body line into a list, and "[ ] " at the
  // start of a list item into a checklist item; "# " to "### " and "```php " give a
  // heading or Monostyled line, as in Markdown. The space goes in first so Ctrl+Z gives the text back.
  #applyLineShortcut(event) {
    const block = caretBlock(this.#element);
    if (!block || !document.getSelection().isCollapsed) return false;
    const prefix = block.textContent.slice(0, caretOffset(block));
    const kind = isBodyLine(block) ? listKindForShortcut(prefix) : null;
    const language = isBodyLine(block) ? fenceLanguage(prefix) : null;
    const tag = isBodyLine(block) ? blockTagForShortcut(prefix) ?? (language === null ? null : "pre") : null;
    const checkbox = block.tagName === "LI" ? checkboxForShortcut(prefix) : null;
    if (!kind && !tag && !checkbox) return false;
    event.preventDefault();
    document.execCommand("insertText", false, " ");
    this.#checkpoint();
    removeLeadingText(block, prefix.length + 1);
    if (!block.textContent && !block.querySelector("br")) block.append(document.createElement("br"));
    placeCaretAtStart(block);
    if (tag) {
      this.#retype([block], tag);
      this.#labelCodeAtCaret(language);
    } else if (kind) this.#toggleList(kind);
    else this.#makeChecklistItem(block, checkbox.checked);
    this.#changed();
    return true;
  }

  // "->" becomes "→" as the ">" is typed, and "—" then ">" becomes "⟶". The typed character goes
  // in first so Ctrl+Z gives back what was typed.
  #substituteWhileTyping() {
    const previous = this.#lastSubstitution;
    this.#lastSubstitution = null;
    const { focusNode: text, focusOffset: offset, isCollapsed } = document.getSelection();
    if (!isCollapsed || text?.nodeType !== Node.TEXT_NODE || !this.#element.contains(text) || text.parentElement.closest(LITERAL_TEXT)) return;
    const isRightAfter = previous?.text === text && previous.end === offset - 1;
    const change = retypedRun(text.data.slice(0, offset), isRightAfter ? previous : null);
    if (!change) return;
    this.#checkpoint();
    const start = offset - change.length;
    text.replaceData(start, change.length, change.text);
    placeCaret(text, start + change.text.length);
    if (change.substitution) this.#lastSubstitution = { ...change.substitution, text, end: start + change.text.length };
  }

  // macOS smart quotes: the straight quote goes in first so Ctrl+Z gives it back.
  #typeSmartQuote(event) {
    if (caretElement(this.#element)?.closest(LITERAL_TEXT)) return;
    event.preventDefault();
    document.execCommand("insertText", false, event.key);
    const { focusNode: text, focusOffset: offset } = document.getSelection();
    if (text?.nodeType !== Node.TEXT_NODE) return;
    this.#checkpoint();
    text.replaceData(offset - 1, 1, smartQuote(event.key, text.data[offset - 2]));
    placeCaret(text, offset);
    this.#changed();
  }

  #makeChecklistItem(item, checked) {
    if (item.parentElement.tagName === "UL") applyListKind(item.parentElement, "checklist");
    else this.#toggleList("checklist");
    const current = caretElement(this.#element)?.closest(CHECKLIST_ITEM) ?? item;
    current.setAttribute("data-checked", String(checked));
  }

  #onMouseDown(event) {
    const item = event.target.closest?.(CHECKLIST_ITEM);
    if (!item || event.target !== item || !this.#element.isContentEditable) return;
    const circleWidth = parseFloat(getComputedStyle(item).paddingLeft);
    if (event.clientX - item.getBoundingClientRect().left > circleWidth) return;
    event.preventDefault();
    this.#checkpoint();
    const selected = this.#selectedChecklistItems();
    setChecked(selected.includes(item) ? selected : [item], !isChecked(item));
    this.#changed();
  }

  #onCopy(event) {
    const range = this.#rangeToCopy();
    if (!range) return false;
    const content = selectedContent(range);
    event.clipboardData.setData("text/plain", clipboardText(content));
    event.clipboardData.setData("text/html", clipboardHtml(content));
    event.preventDefault();
    return true;
  }

  // With nothing selected, copy and cut take the caret's whole line, as in VS Code.
  #rangeToCopy() {
    const selection = document.getSelection();
    if (!selection.rangeCount || !this.#element.contains(selection.anchorNode)) return null;
    if (!selection.isCollapsed) return withoutNextLineStart(this.#element, selection.getRangeAt(0));
    this.#splitCodeAtSelection();
    const line = caretBlock(this.#element);
    if (!line) return null;
    const range = document.createRange();
    range.selectNode(line);
    return range;
  }

  // execCommand fires no beforeinput, so the cut needs its own undo step.
  #onCut(event) {
    if (!this.#onCopy(event) || !this.#element.isContentEditable) return;
    this.#checkpoint();
    if (document.getSelection().isCollapsed) {
      this.#removeCaretLine();
      return;
    }
    const reachedNextLine = this.#trimSelectionToLine();
    document.execCommand("delete");
    if (reachedNextLine && caretBlock(this.#element)?.textContent === "") this.#removeCaretLine();
  }

  // Replacing a selection that reaches into the next line would pull that line up into this one.
  // Returns whether the selection did reach it.
  #trimSelectionToLine() {
    const selection = document.getSelection();
    if (selection.isCollapsed || !this.#element.contains(selection.anchorNode)) return false;
    const range = selection.getRangeAt(0);
    const trimmed = withoutNextLineStart(this.#element, range);
    if (trimmed === range) return false;
    selection.removeAllRanges();
    selection.addRange(endingInsideText(trimmed));
    return true;
  }

  // Cleaned here, not after the browser pastes: once in the note, a line break of the page's
  // source can't be told from a real one. With Ctrl+Shift+V Chrome offers only the text.
  #onPaste(event) {
    if (!this.#element.isContentEditable) return;
    const html = event.clipboardData.getData("text/html");
    const text = event.clipboardData.getData("text/plain");
    if (!html && !text) return;
    event.preventDefault();
    this.#checkpoint();
    if (this.#matches.isActive() && !text.includes("\n")) {
      this.#matches.insert(text);
      this.#changed();
      return;
    }
    this.#matches.end();
    this.#trimSelectionToLine();
    // HTML pasted into code would put a block inside the code line, so code takes only the text.
    const isIntoCode = Boolean(caretElement(this.#element)?.closest("pre"));
    const cleanHtml = html && !isIntoCode ? sanitizePastedHtml(html) : "";
    if (cleanHtml) document.execCommand("insertHTML", false, cleanHtml);
    else this.#insertPlainText(text);
    this.#keepPastedLinesAsItems();
    this.#ensureContent();
    this.#changed();
  }

  #keepPastedLinesAsItems() {
    const item = caretElement(this.#element)?.closest("li");
    if (!item) return;
    const saved = saveSelection();
    restoreSelection(saved, splitParagraphsIntoItems(item));
  }

  #insertPlainText(text) {
    const lines = normalizeLineBreaks(text).replace(/\n$/, "");
    const caretAt = caretElement(this.#element);
    if (!lines.includes("\n") || caretAt?.closest("pre")) document.execCommand("insertText", false, lines);
    else if (caretAt?.closest("li")) this.#insertLinesAsItems(lines.split("\n").filter(Boolean), caretAt.closest("li").parentElement);
    else document.execCommand("insertHTML", false, plainTextToHtml(text));
  }

  // Blank lines are dropped: Enter on an empty item would leave the list.
  #insertLinesAsItems(lines, list) {
    const existing = new Set(list.children);
    lines.forEach((line, index) => {
      if (index > 0) document.execCommand("insertParagraph");
      document.execCommand("insertText", false, line);
    });
    [...list.children].filter((item) => !existing.has(item)).forEach(clearItemState);
  }

  #removeCaretLine() {
    const line = caretBlock(this.#element);
    const after = nextLine(this.#element, line);
    const before = previousLine(this.#element, line);
    removeLine(line);
    if (after) placeCaretAtStart(after);
    else if (before) placeCaretAtEnd(before);
    this.#ensureContent();
    this.#changed();
  }

  #onClick(event) {
    const link = event.target.closest?.("a[href]");
    if (!link) return;
    event.preventDefault();
    // A plain click must stay free for placing the caret and selecting the link's text.
    const opensLink = (this.#isMac ? event.metaKey : event.ctrlKey) || !this.#element.isContentEditable;
    if (opensLink) window.open(link.href, "_blank", "noopener");
  }

  // Block quote toggles, as in Notes; the other styles only set.
  #setBlock(tag) {
    const lines = this.#selectedLines();
    const isQuoteOff = tag === "blockquote" && lines.length > 0 && lines.every((line) => line.tagName === "BLOCKQUOTE");
    this.#retype(lines, isQuoteOff ? "p" : tag);
  }

  #retype(lines, tag) {
    const saved = saveSelection();
    restoreSelection(saved, new Map(lines.map((line) => [line, setBlockType(line, tag)])));
  }

  // Turns the list off only when every selected line is already in a list of this kind.
  #toggleList(kind) {
    const command = kind === "numbered" ? "insertOrderedList" : "insertUnorderedList";
    const isOfKind = (line) => listOf(line) !== null && listKind(listOf(line)) === kind;
    const selected = this.#selectedLines();
    if (selected.length > 0 && selected.every(isOfKind)) {
      document.execCommand(command);
      return;
    }
    this.#retype(selected.filter((line) => !LIST_READY_TAGS.has(line.tagName)), "p");
    const lists = new Set(this.#putLinesInList(command).map(listOf).filter(Boolean));
    for (const list of lists) applyListKind(list, kind);
    const saved = saveSelection();
    lists.forEach(liftListOutOfParagraph);
    restoreSelection(saved);
  }

  // Chrome would take lines already in such a list out of it, so those are left alone.
  #putLinesInList(command) {
    const lines = this.#selectedLines();
    const isInList = (line) => listOf(line) !== null && listCommand(listOf(line)) === command;
    const listed = lines.filter(isInList);
    if (listed.length > 0) return [...listed, ...this.#runOnEachLine(command, lines.filter((line) => !isInList(line)))];
    document.execCommand(command);
    return this.#selectedLines();
  }

  // Chrome's list and block commands rebuild the line and drop the caret at its start.
  #keepCaretInBlock(change) {
    const before = document.getSelection().isCollapsed ? caretBlock(this.#element) : null;
    const offset = before ? caretOffset(before) : null;
    change();
    const after = caretBlock(this.#element);
    if (after && offset !== null) setCaretOffset(after, offset);
  }

  #matchNestedListKind() {
    for (const list of new Set(withoutNestedLines(this.#selectedLines()).map(listOf))) {
      const parent = list?.parentElement.closest("ul,ol");
      if (parent && parent.tagName === list.tagName) applyListKind(list, listKind(parent));
    }
  }

  // Ticks every selected item, or unticks them when all are ticked.
  #toggleSelectedChecks() {
    const items = this.#selectedChecklistItems();
    setChecked(items, !items.every(isChecked));
  }

  #selectedChecklistItems() {
    return [...new Set(this.#selectedLines().map((line) => line.closest(CHECKLIST_ITEM)).filter(Boolean))];
  }

  #uncheckNewItem() {
    const item = itemCreatedBySplit(this.#itemBeforeEnter, caretElement(this.#element)?.closest(CHECKLIST_ITEM) ?? null);
    this.#itemBeforeEnter = null;
    if (!item?.matches(CHECKLIST_ITEM)) return;
    item.setAttribute("data-checked", "false");
    item.removeAttribute("data-points");
    item.removeAttribute("data-status");
  }

  #linkifyBeforeCaret() {
    const selection = document.getSelection();
    const node = selection.focusNode;
    if (!selection.isCollapsed || node?.nodeType !== Node.TEXT_NODE) return null;
    if (!this.#element.contains(node) || node.parentElement.closest("a")) return null;
    const end = selection.focusOffset;
    const match = node.textContent.slice(0, end).match(URL_BEFORE_CARET);
    if (!match) return null;
    this.#checkpoint();
    const url = linkableUrl(match[1]);
    const punctuation = match[1].length - url.length;
    const range = document.createRange();
    range.setStart(node, end - match[1].length);
    range.setEnd(node, end - punctuation);
    const link = document.createElement("a");
    link.href = url;
    range.surroundContents(link);
    if (punctuation > 0) placeCaret(link.nextSibling, punctuation);
    else placeCaretAfter(link);
    return link;
  }

  #sanitizeInPlace() {
    const caret = caretOffset(this.#element);
    this.#element.innerHTML = sanitizeHtml(this.#element.innerHTML);
    setCaretOffset(this.#element, caret);
  }

  #ensureContent() {
    const element = this.#element;
    if (element.textContent !== "" || element.querySelector(TEXT_LINES)) return;
    element.innerHTML = this.#emptyHtml;
    placeCaretAtStart(element.firstElementChild);
  }

  #checkpointTyping(inputType) {
    const kind = inputType === "insertText" ? "type" : inputType.startsWith("delete") ? "delete" : inputType;
    const now = Date.now();
    const continuesBurst = BURST_KINDS.has(kind) && kind === this.#lastInput.kind && now - this.#lastInput.at < TYPING_PAUSE_MS;
    if (!continuesBurst) this.#checkpoint();
    this.#lastInput = { at: now, kind };
  }

  #checkpoint() {
    this.#history.record(this.#snapshot());
    this.#lastInput = { at: 0, kind: "" };
  }

  #snapshot() {
    return { html: this.#element.innerHTML, caret: caretOffset(this.#element) };
  }

  #undo() {
    const previous = this.#history.undo(this.#snapshot());
    if (previous) this.#restore(previous);
  }

  #redo() {
    const next = this.#history.redo(this.#snapshot());
    if (next) this.#restore(next);
  }

  #restore(snapshot) {
    this.#element.innerHTML = snapshot.html;
    setCaretOffset(this.#element, snapshot.caret);
    this.#lastInput = { at: 0, kind: "" };
    this.#changed();
    this.#scrollToCaret();
  }

  #rememberSelection() {
    const selection = document.getSelection();
    if (selection.rangeCount && this.#element.contains(selection.anchorNode)) this.#savedRange = selection.getRangeAt(0).cloneRange();
  }

  #restoreSelection() {
    const selection = document.getSelection();
    if ((selection.rangeCount && this.#element.contains(selection.anchorNode)) || !this.#savedRange) return;
    this.#element.focus();
    selection.removeAllRanges();
    selection.addRange(this.#savedRange);
  }

  #changed() {
    this.#stripBrowserStyling();
    unifyCodeLanguages(this.#element);
    this.#onChange(this.#element.innerHTML);
    this.#codeToolbar.update();
    refreshCodeColours(this.#element);
  }

  // Chrome pins the old look on text with inline styles when lines merge, a list changes type or
  // bold is toggled in a heading. Notes have no inline styles, so these only get in the way.
  #stripBrowserStyling() {
    const styled = this.#element.querySelectorAll("[style]");
    const wrappers = this.#element.querySelectorAll("span, font");
    if (styled.length === 0 && wrappers.length === 0) return;
    const saved = saveSelection();
    styled.forEach((element) => element.removeAttribute("style"));
    wrappers.forEach((wrapper) => wrapper.replaceWith(...wrapper.childNodes));
    restoreSelection(saved);
  }
}

const isBodyLine = (block) => block.tagName === "P" || block.tagName === "DIV";

const listOf = (line) => line.closest("ul,ol");

function listKind(list) {
  if (list.tagName === "OL") return "numbered";
  if (list.classList.contains("checklist")) return "checklist";
  if (list.classList.contains("dashed")) return "dashed";
  return "bulleted";
}

const listCommand = (list) => (list.tagName === "OL" ? "insertOrderedList" : "insertUnorderedList");

function applyListKind(list, kind) {
  if (kind === "checklist" || kind === "dashed") list.setAttribute("class", kind);
  else list.removeAttribute("class");
  for (const item of list.children) {
    if (kind !== "checklist") item.removeAttribute("data-checked");
    else if (!item.hasAttribute("data-checked")) item.setAttribute("data-checked", "false");
  }
}

const isChecked = (item) => item.getAttribute("data-checked") === "true";

function setChecked(items, checked) {
  for (const item of items) {
    item.setAttribute("data-checked", String(checked));
    popCheck(item);
  }
}

// The text inside range, each part split off into its own text node so it can change alone.
function splitSelectedText(range) {
  const root = range.commonAncestorContainer;
  const walker = document.createTreeWalker(root.nodeType === Node.TEXT_NODE ? root.parentNode : root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (range.intersectsNode(node)) nodes.push(node);
  return nodes.flatMap((node) => {
    const start = node === range.startContainer ? range.startOffset : 0;
    const end = node === range.endContainer ? range.endOffset : node.length;
    if (start >= end) return [];
    if (end < node.length) node.splitText(end);
    return [start > 0 ? node.splitText(start) : node];
  });
}

function isRangeEndAtEndOf(range, element) {
  const rest = document.createRange();
  rest.selectNodeContents(element);
  rest.setStart(range.endContainer, range.endOffset);
  return rest.toString() === "";
}

// Each break counts as one character, as pointInCodeLines expects.
function textOffsetIn(block, node, offset) {
  const before = document.createRange();
  before.setStart(block, 0);
  before.setEnd(node, offset);
  const text = before.cloneContents();
  return text.textContent.length + text.querySelectorAll("br").length;
}

function topBlockAtCaret(root) {
  let node = caretElement(root);
  while (node && node.parentElement !== root) node = node.parentElement;
  return node && node !== root ? node : null;
}
