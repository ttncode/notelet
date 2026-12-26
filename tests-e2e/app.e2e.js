// Runs against the built app through tauri-driver (see .github/workflows/ci.yml); not part of npm test.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { HOTKEYS } from "../app/hotkeys.js";
import { newSession } from "./webdriver.js";

const APPLICATION = process.env.NOTELET_APP ?? "desktop/target/release/notelet.exe";
// Longer than the editor's save delay, so the note is on disk.
const SAVE_SETTLE_MS = 1500;
const STEP_SETTLE_MS = 400;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const comboName = ({ mod, alt, shift, code }) => [code, Boolean(mod), Boolean(alt), Boolean(shift)].join();
const noteCount = "return document.querySelectorAll('#note-list .note-row').length";

let app;

before(async () => {
  app = await newSession(APPLICATION);
  // The note count is filled in once the notes are loaded and the keys are wired; a key pressed
  // before that is lost.
  await app.waitFor("return Boolean(window.__TAURI__) && document.getElementById('note-count').textContent !== ''");
  await sleep(STEP_SETTLE_MS);
});

after(async () => {
  await app?.end();
});

async function newNoteInEditor(text) {
  await app.press({ alt: true, code: "KeyN" });
  await app.waitFor("return document.activeElement?.closest('#editor') !== null");
  await app.type(text);
}

test("every default in-app shortcut reaches the page", async () => {
  await newNoteInEditor("shortcut check");
  await app.execute(`
    window.__seen = [];
    window.__record = (event) => {
      if (/^(Control|Alt|Shift|Meta)/.test(event.code)) return;
      window.__seen.push([event.code, event.ctrlKey, event.altKey, event.shiftKey].join());
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    addEventListener("keydown", window.__record, { capture: true });
  `);
  for (const combo of HOTKEYS) await app.press(combo);
  const seen = new Set(await app.execute("removeEventListener('keydown', window.__record, { capture: true }); return window.__seen"));
  const missing = HOTKEYS.filter((combo) => !seen.has(comboName(combo))).map((combo) => `${combo.id} (${comboName(combo)})`);
  assert.deepEqual(missing, []);
});

test("Alt+N adds a note and Alt+1 / Alt+3 move between the list and the note", async () => {
  const before = await app.execute(noteCount);
  await newNoteInEditor("second");
  assert.equal(await app.execute(noteCount), before + 1);
  await app.press({ alt: true, code: "Digit1" });
  await app.waitFor("return document.activeElement?.closest('#note-list') !== null");
  await app.press({ alt: true, code: "Digit3" });
  await app.waitFor("return document.activeElement?.closest('#editor') !== null");
});

test("Ctrl+/ opens and closes the shortcut list; Ctrl+Shift+F goes to search", async () => {
  await app.press({ mod: true, code: "Slash" });
  await app.waitFor("return document.getElementById('help').open");
  await app.press({ mod: true, code: "Slash" });
  await app.waitFor("return !document.getElementById('help').open");
  await app.press({ mod: true, shift: true, code: "KeyF" });
  await app.waitFor("return document.activeElement?.id === 'search'");
  await app.press({ code: "Escape" });
});

test("Ctrl+F finds in the note, Enter steps and Esc leaves the match selected", async () => {
  await newNoteInEditor("find me, then find me again");
  await app.press({ mod: true, code: "KeyF" });
  await app.waitFor("return document.activeElement?.classList.contains('find-input')");
  await app.type("find");
  await app.waitFor("return document.querySelector('.find-count').textContent === '1 of 2'");
  await app.press({ code: "Enter" });
  await app.waitFor("return document.querySelector('.find-count').textContent === '2 of 2'");
  await app.press({ code: "Escape" });
  await app.waitFor("return document.getElementById('find-bar').hidden");
  assert.equal(await app.execute("return document.getSelection().toString()"), "find");
  assert.equal(await app.execute("return document.activeElement?.id"), "editor");
});

test("Ctrl+Down and Ctrl+Up scroll the note and leave the caret", async () => {
  await newNoteInEditor("scroll me");
  await app.execute("document.getElementById('editor').style.minHeight = '300vh'; document.getElementById('editor-scroll').scrollTop = 0");
  const caret = "const { anchorNode, anchorOffset } = getSelection(); return [anchorNode.textContent, anchorOffset]";
  const scrollTop = "return document.getElementById('editor-scroll').scrollTop";
  const before = await app.execute(caret);
  await app.press({ mod: true, code: "ArrowDown" });
  assert.ok(await app.execute(scrollTop) > 0);
  await app.press({ mod: true, code: "ArrowUp" });
  assert.equal(await app.execute(scrollTop), 0);
  assert.deepEqual(await app.execute(caret), before);
  await app.execute("document.getElementById('editor').style.minHeight = ''");
});

test("moving a line and undoing scroll the note to the caret", async () => {
  await newNoteInEditor("follow me");
  for (let line = 0; line < 60; line += 1) await app.press({ mod: true, code: "Enter" });
  const isCaretInView = `
    const { focusNode } = getSelection();
    const line = (focusNode.nodeType === 1 ? focusNode : focusNode.parentElement).getBoundingClientRect();
    const view = document.getElementById('editor-scroll').getBoundingClientRect();
    // The caret is a little shorter than its line.
    const slack = 4;
    return line.top >= view.top - slack && line.bottom <= view.bottom + slack`;
  assert.equal(await app.execute(isCaretInView), true);
  await app.type("last");
  for (let step = 0; step < 50; step += 1) await app.press({ alt: true, code: "ArrowUp" });
  assert.equal(await app.execute(isCaretInView), true);
  await app.execute("const scroller = document.getElementById('editor-scroll'); scroller.scrollTop = scroller.scrollHeight");
  await app.press({ mod: true, code: "KeyZ" });
  assert.equal(await app.execute(isCaretInView), true);
});

test("every selected line is ticked, duplicated and listed together", async () => {
  await newNoteInEditor("lines");
  const item = (text) => `<li data-checked="true">${text}</li>`;
  const select = (html) => app.execute(`
    const editor = document.getElementById('editor');
    editor.innerHTML = ${JSON.stringify(html)};
    const [first, last] = editor.querySelectorAll('.from, .to');
    getSelection().setBaseAndExtent(first.firstChild, 0, last.firstChild, 1);
    editor.querySelectorAll('.from, .to').forEach((line) => line.removeAttribute('class'))`);
  const checks = "return [...document.querySelectorAll('#editor li')].map((item) => item.dataset.checked).join()";
  const lines = "return [...document.querySelectorAll('#editor p, #editor li')].map((line) => line.tagName + line.textContent).join()";
  const selected = (text, end) => item(text).replace("<li", `<li class="${end}"`);

  await select(`<ul class="checklist">${item("a")}${selected("b", "from")}${selected("c", "to")}</ul>`);
  await app.press({ mod: true, shift: true, code: "KeyU" });
  assert.equal(await app.execute(checks), "true,false,false");
  await app.press({ mod: true, shift: true, code: "KeyU" });
  assert.equal(await app.execute(checks), "true,true,true");
  await app.execute(`
    const circle = document.querySelectorAll('#editor li')[1];
    const { left, top } = circle.getBoundingClientRect();
    circle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: left + 5, clientY: top + 5 }))`);
  assert.equal(await app.execute(checks), "true,false,false");

  await select('<p class="from">a</p><p class="to">b</p><p>c</p>');
  await app.press({ alt: true, shift: true, code: "ArrowDown" });
  assert.equal(await app.execute(lines), "Pa,Pb,Pa,Pb,Pc");

  await select(`<ul class="checklist">${item("a")}${selected("b", "from")}</ul><p class="to">c</p>`);
  await app.press({ mod: true, shift: true, code: "KeyC" });
  assert.equal(await app.execute(lines), "LIa,LIb,LIc");
  assert.equal(await app.execute(checks), "true,true,false");
  assert.equal(await app.execute("return getSelection().toString()"), "b\nc");
});

test("Ctrl+Z undoes typing", async () => {
  await newNoteInEditor("undo me");
  const typed = await app.execute("return document.getElementById('editor').innerText");
  await app.press({ mod: true, code: "KeyZ" });
  await sleep(STEP_SETTLE_MS);
  assert.notEqual(await app.execute("return document.getElementById('editor').innerText"), typed);
});

test("Alt+Left goes back exactly one step", async () => {
  await app.press({ alt: true, code: "Digit1" });
  await sleep(STEP_SETTLE_MS);
  await app.press({ alt: true, code: "Digit3" });
  await sleep(STEP_SETTLE_MS);
  const depth = await app.execute("return history.state.depth");
  await app.press({ alt: true, code: "ArrowLeft" });
  await sleep(STEP_SETTLE_MS);
  assert.equal(await app.execute("return history.state.depth"), depth - 1);
});

test("Alt+Enter maximizes and restores the window", async () => {
  const width = await app.execute("return window.outerWidth");
  await app.press({ alt: true, code: "Enter" });
  await app.waitFor(`return window.outerWidth > ${width}`);
  await app.press({ alt: true, code: "Enter" });
  await app.waitFor(`return window.outerWidth === ${width}`);
});

test("browser keys do nothing: reload, zoom and print", async () => {
  await app.execute("window.__sentinel = 1; window.__printed = false; addEventListener('beforeprint', () => { window.__printed = true; })");
  const ratio = await app.execute("return devicePixelRatio");
  await app.press({ code: "F5" });
  await app.press({ mod: true, code: "KeyR" });
  await app.press({ mod: true, code: "Equal" });
  await app.press({ mod: true, code: "Minus" });
  await app.press({ mod: true, code: "KeyP" });
  await sleep(SAVE_SETTLE_MS);
  assert.equal(await app.execute("return window.__sentinel"), 1);
  assert.equal(await app.execute("return devicePixelRatio"), ratio);
  assert.equal(await app.execute("return window.__printed"), false);
});

test("a note opened after All Sprints shows its text", async () => {
  await app.press({ alt: true, code: "KeyS" });
  await app.waitFor("return document.querySelector('#board:not([hidden]) [data-action=\"all-sprints\"]') !== null");
  await app.execute("document.querySelector('#board [data-action=\"all-sprints\"]').click()");
  await app.waitFor("return document.getElementById('board').dataset.screen === 'all'");
  await app.press({ alt: true, code: "KeyN" });
  await app.waitFor("return document.getElementById('board').hidden");
  assert.equal(await app.execute("return document.getElementById('editor').checkVisibility()"), true);
});

test("a note survives a restart", async () => {
  const marker = `persist-${Date.now()}`;
  await newNoteInEditor(marker);
  await sleep(SAVE_SETTLE_MS);
  await app.end();
  app = await newSession(APPLICATION);
  await app.waitFor(`return document.getElementById('note-list')?.innerText.includes(${JSON.stringify(marker)})`, 10000);
});
