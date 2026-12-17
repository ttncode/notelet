<p align="center">
  <img src="app/icons/icon-128.png" width="88" alt="">
</p>

<h1 align="center">Notelet</h1>

<p align="center">
  Notes for Windows in the style of iPhone Notes, with sprint tracking built in.<br>
  No account, no sync, nothing sent anywhere.
</p>

<p align="center">
  <a href="https://github.com/ttncode/notelet/releases/latest"><img src="https://img.shields.io/github/v/release/ttncode/notelet" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/ttncode/notelet" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-blue" alt="Windows 10 and 11">
</p>

<p align="center">
  <a href="https://github.com/ttncode/notelet/releases/latest"><b>Download</b></a> ·
  <a href="#install">Install</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#sprints">Sprints</a> ·
  <a href="#keyboard-shortcuts">Shortcuts</a> ·
  <a href="#back-up-and-restore">Backups</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/notelet-dark.png">
  <img src="assets/screenshots/notelet-light.png" width="900" alt="Notelet with the pinned Sprints note open on the current sprint: a donut of points by status shows done points against the goal above the sprint's tasks, each with points and a status, then the month card; the notes list on the left shows Pinned and Notes cards">
</picture>

## Highlights

- **Feels like Notes.** Title, Heading and Body styles, bulleted, dashed, numbered and check lists, pinned notes, Recently Deleted, light and dark themes. In a narrow window it switches to the iPhone layout and its slide between screens.
- **Sprints in one note.** Every sprint and a Backlog live in one Sprints note: a points donut, goals per sprint and per month, drag-and-drop tasks and a rich-text note for each task.
- **Type it plainly, see it typeset.** `->`, `<-`, `==>`, `<=` and friends become →, ←, ⇒, ≤ drawn in JetBrains Mono's style; `--` becomes —, `...` becomes …, and quotes curl. `# `, `- ` and ```` ``` ```` start a heading, a list or a code block, and Ctrl+Z right after gives back what you typed.
- **Code blocks.** Typing ```` ``` ```` starts one at once, as in Notion. Enter adds a code line, and Shift+Enter or Shift+↓ steps out below the block, taking the code after the caret with it. Pick the language from the block's corner for syntax colours, copy the block with one click, and copy it with other text to get a Markdown code fence.
- **Keyboard first.** Every button has a shortcut, and you can change any of them.
- **Back and forward.** The mouse's side buttons and Alt+← / Alt+→ step through screens.
- **Private.** Notes stay in one file on your PC. Export a backup file whenever you like.


## Screenshots

### Notes, with every text style

Title, Heading and Subheading, **bold**, *italic*, underline and ~~strikethrough~~, links, checklists, bulleted, dashed, numbered and nested lists, and Monostyled text.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/notelet-note-dark.png">
  <img src="assets/screenshots/notelet-note-light.png" width="900" alt="A note called Release Checklist showing a title, a heading, body text with bold, italic, underline, strikethrough and a link, a subheading, a checklist with two items ticked, bulleted, nested, dashed and numbered lists, and monostyled text">
</picture>

### The iPhone layout

In a narrow window, Notelet shows one screen at a time and slides between them like iPhone Notes.

<table>
  <tr>
    <td align="center" width="33%"><img src="assets/screenshots/notelet-narrow-list.png" width="240" alt="Notes list with Pinned and Notes cards, 24-hour times, the note count and the compose button"><br><sub><b>Notes list</b></sub></td>
    <td align="center" width="33%"><img src="assets/screenshots/notelet-narrow-note.png" width="240" alt="Current sprint with its status donut and its tasks, each with points and a status"><br><sub><b>Current sprint</b></sub></td>
    <td align="center" width="33%"><img src="assets/screenshots/notelet-narrow-task.png" width="240" alt="A task open with its title, points, status, sprint and a note with a checklist item"><br><sub><b>A task and its note</b></sub></td>
  </tr>
  <tr>
    <td align="center"><img src="assets/screenshots/notelet-narrow-all-sprints.png" width="240" alt="All Sprints grouped by month, each sprint with done and goal points and a progress bar, and the Backlog"><br><sub><b>All Sprints by month</b></sub></td>
    <td align="center"><img src="assets/screenshots/notelet-narrow-settings.png" width="240" alt="Sprint Settings sheet with the sprint's name, dates and goal and the statuses that count as done"><br><sub><b>Sprint Settings</b></sub></td>
    <td align="center"><img src="assets/screenshots/notelet-narrow-shortcuts.png" width="240" alt="Keyboard Shortcuts sheet recording a new key for Open Sprints, with a hint on how to cancel"><br><sub><b>Changing a shortcut</b></sub></td>
  </tr>
</table>

Notelet is an independent project and is not affiliated with or endorsed by Apple.

## Install

1. Download `Notelet_<version>_x64-setup.exe` from [Releases](https://github.com/ttncode/notelet/releases/latest).
2. Run it. Windows may warn about an unknown publisher the first time, because the installer is not code-signed: click **More info**, then **Run anyway**. It installs for your account only, so no admin rights are needed.
3. Notelet opens, adds an icon to the system tray and starts with Windows from then on.

Closing the window (X) only hides it; click the tray icon to bring it back. To quit, right-click the tray icon → **Quit Notelet**. Turn off **Start with Windows** in the same menu if you don't want it at login. The window remembers its size and place; `Alt+Enter` or the ⤢ button maximizes and restores it.

## Update

Notelet checks for a new version once a day. When one is ready, the tray menu shows **Restart to update to X.Y.Z**; click it and Notelet saves what you are typing, installs the update and reopens.

To check now, right-click the tray icon → **Check for updates**. Notelet tells you it is up to date, or asks before installing the new version. If the check fails, the message says why; download the installer from [Releases](https://github.com/ttncode/notelet/releases/latest) and run it over the installed app instead. Your notes are kept.

Installed Notelet before 30 November 2026 (versions 0.1.0 to 0.11.1 of the earlier numbering)? Those builds do not offer the new 0.1.0 as an update. Run the 0.1.0 installer once by hand; your notes are kept.

## Uninstall

Settings → Apps → Installed apps → **Notelet** → Uninstall. Your notes stay in `%APPDATA%\com.ttncode.notelet\`; delete that folder too to remove them for good. Export a backup first if you might want them later.

## Support

- Something broken? [Report a bug](https://github.com/ttncode/notelet/issues/new?template=bug_report.yml), or use **Help → Report a bug** in the tray menu, which fills in your version.
- An idea? [Request a feature](https://github.com/ttncode/notelet/issues/new?template=feature_request.yml).
- A security problem? Report it privately as described in [SECURITY.md](SECURITY.md).

## Back up and restore

Notes live in `%APPDATA%\com.ttncode.notelet\notelet.json`, with the previous save kept beside it as `notelet.json.bak`. If the file is ever damaged, Notelet opens the last good copy, or moves the damaged file aside (it is never deleted) and offers Import. The file stays on this PC only, so export regularly.

- **Export** saves every note, sprint, setting and custom shortcut to one `.json` file.
- **Import** merges a backup back in: a note with the same ID is replaced, and everything else is kept. Backups from any earlier version import, and old task-tracking notes in them join the Sprints note.

## Sprints

Press `Alt+S` (or the compose button → **Sprints**) to open the Sprints note. It holds every sprint and a Backlog, and opens on the current sprint.

| On the sprint screen | What it does |
|---|---|
| Donut | The sprint's points by status, with done points against the goal in the middle and what is left below. |
| Tasks | Each row has a title, points and a status. **+ Add Task** opens a line; Enter adds the task and starts the next, Esc stops. |
| A task | Click it to change its title, points, status or sprint, write a note with the usual text styles and checklists, or delete it. |
| Moving tasks | Drag to reorder, or drop on another sprint or the Backlog under **Other Lists**. Alt+↑ / Alt+↓ moves the focused task. |
| Month card | Adds up the sprints that end in that month. The goal is their goals added up, unless you type your own; clear it to go back to the sum. |
| ⚙ Settings | The sprint's name, dates and goal; how long new sprints run (1–4 weeks, 2 by default); which statuses count as done for sprints and for months (Done by default); the status list; delete a sprint (its tasks go to the Backlog). |

**All Sprints** lists every sprint by month with each month's progress, and **+ New Sprint** starts one the working day after the latest ends and runs to the Friday of its last week, with the same goal. When a sprint has ended with open tasks, one button moves them to the next sprint or the Backlog. Anything else goes in **Notes** under the sprint, as ordinary note text.

Task tracking notes from earlier versions are merged into the Sprints note automatically: each becomes a sprint, ticked tasks count as Done, Last Sprint tasks not already on the board go to the Backlog, and any text of their own stays as a normal note under the old title.

## Keyboard shortcuts

Press `Ctrl+/` (`⌘/` on Mac) for the full list, grouped by topic. Every button shows its shortcut in its tooltip, and lists, menus and sheets also work with Tab, the arrow keys, Enter and Esc.

| Action | Windows and Linux | Mac |
|---|---|---|
| New note | `Alt+N` | `⌥N` |
| Open Sprints | `Alt+S` | `⌥S` |
| Find in the note (Enter / Shift+Enter: next / previous, Esc or the key again: done) | `Ctrl+F` | `⌘F` |
| Select the word, again to add the next match; typing changes all of them (Esc: done) | `Ctrl+D` | `⌘D` |
| Select all matches of the word or selection | `Ctrl+Shift+L` | `⇧⌘L` |
| Search notes; the note you open shows the matches | `Ctrl+Shift+F` | `⇧⌘F` |
| Go to the notes list / the note | `Alt+1` / `Alt+3` | `⌥1` / `⌥3` |
| Text styles menu | `Alt+A` | `⌥A` |
| Checklist | `Ctrl+Shift+C` | `⇧⌘C` |
| Tick / untick the checklist item, or every selected one | `Ctrl+Shift+U` | `⇧⌘U` |
| Block quote | `Ctrl+'` | `⌘'` |
| Move line / duplicate line | `Alt+↑↓` / `Alt+Shift+↑↓` | `⌥↑↓` / `⌥⇧↑↓` |
| Scroll the note, caret stays | `Ctrl+↑↓` | `⌘↑↓` |
| Change case: lower, UPPER, Title | `Shift+F3` | `⇧F3` |
| Back / Forward | mouse side buttons, `Alt+←` / `Alt+→` | mouse side buttons, `⌘[` / `⌘]` |
| All shortcuts | `Ctrl+/` | `⌘/` |

`Ctrl+click` (`⌘`-click on Mac) opens a link in a note; a plain click only places the caret.

Text styles follow Notes for Mac with Ctrl in place of Cmd. A few actions use Alt instead, such as `Alt+N` for a new note.

**To change a shortcut**, click its key in the list and press the new one. Esc, Tab or a click elsewhere cancels; Backspace removes the key. Keys Windows keeps, and browser keys such as `Ctrl+N`, `Ctrl+T` and `Ctrl+W`, are refused; a key another shortcut uses asks before taking it over. ↺ resets one shortcut; **Reset All to Default** resets them all.

## Development

```bash
npm install
npm test                  # unit tests for the UI modules
node tools/make-icons.mjs # regenerate icons, then: npx tauri icon desktop/icons/source.png -o desktop/icons
python3 tools/build-arrow-font.py …  # rebuild the arrow font; see the script for the steps
npm run tauri dev         # run the app (Windows, with Rust and the MSVC build tools)
```

The UI lives in `app/` (HTML, CSS and plain ES modules, no build step) and runs inside the Tauri shell in `desktop/`. CI on Windows runs the unit tests, `cargo test`, clippy, a release build and end-to-end tests that press every shortcut in the built app. Working in WSL, where the Windows toolchain is not available, push a branch and let CI build it.

Releasing is described in [RELEASING.md](RELEASING.md).

## License

[MIT](LICENSE)
