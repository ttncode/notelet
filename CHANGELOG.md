# Changelog

All notable changes to Notelet are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.5.0] - 2026-12-31

### Changed

- Everything moves on springs: menus grow out of their button, sheets rise and settle, the notes list slides away and back, and buttons give way when pressed. A menu, sheet or the notes list reversed halfway turns around where it is. Nothing moves when Windows is set to show no animations.
- Notes and tasks glide to their new place when they are pinned, moved, added or deleted.
- Typing, searching and opening a note are several times faster, most of all with hundreds of notes.
- Scrolling no longer rewrites the notes file. The open note and its scroll position are saved when Notelet loses focus.
- Saving no longer holds up the window when the disk is slow.
- Notelet asks Windows to use less memory for it while it waits in the tray.

## [0.4.3] - 2026-12-26

### Changed

- Typing and searching stay fast with many notes: each note's text is read once instead of on every keystroke.
- The notes file is no longer rewritten when nothing changed, such as after scrolling back to the same place.

### Fixed

- Notelet opens its window again after an update, even when it had started hidden in the tray at login.

## [0.4.2] - 2026-12-21

### Fixed

- Subheading is slightly larger than body text, so it no longer looks the same as a bold line.

## [0.4.1] - 2026-12-17

### Fixed

- `Ctrl+Shift+U` (`⇧⌘U` on Mac), or a click on the circle of a selected item, ticks or unticks every selected checklist item instead of one.
- Duplicate line copies every selected line and keeps the selection, instead of copying only the last one.
- Indent, outdent and the list buttons act on every selected line when the selection mixes list items and body text. Before, some lines were skipped, turned into quotes or dropped out of their list.
- Move line works when the selection holds an item and its nested items.
- Styles and ticks leave out a parent item when the selection starts in its nested items.

## [0.4.0] - 2026-12-16

### Changed

- `Ctrl+↑` and `Ctrl+↓` scroll the note one line and leave the caret where it is, as in VS Code, instead of moving it by paragraph.

### Fixed

- Moving, duplicating, inserting, indenting or selecting lines, and Undo and Redo, scroll the note to keep the caret in view.

## [0.3.1] - 2026-12-05

### Fixed

- With several matches selected (`Ctrl+D`, `Ctrl+Shift+L`), `←` and `→` move every cursor instead of going back to one.
- `Shift+Enter` in a code block steps out onto a new line below it, like `Shift+↓`, instead of breaking the code line inside the block.

## [0.3.0] - 2026-12-05

### Added

- `Ctrl+D` selects the word at the caret, and each press after adds its next match, as in VS Code. `Ctrl+Shift+L` selects every match. Typing, `Backspace`, `Delete` and paste then change all the selected matches at once; `Esc`, a click or any other key ends it.

### Changed

- Checklist is now `Ctrl+Shift+C` (`⇧⌘C` on Mac), since `Ctrl+Shift+L` selects all matches.
- `Ctrl+F` closes the find bar when it is open.
- `->`, `<->`, `=>`, `--`, `...` and the other symbols turn into →, ↔, ≥, — and … as you type the last character, without waiting for `Space`. Typing on extends them (`—` then `>` gives ⟶), and a longer run such as `--->` goes back to what you typed.
- Duplicate line is now `Alt+Shift+↑↓` (`⌥⇧↑↓` on Mac), as in VS Code. A shortcut you changed yourself keeps your key.

## [0.2.0] - 2026-12-03

### Added

- `Shift+↓` in a code block steps out onto a new line below it. Text after the caret, and the code lines under it, come out of the block too.

### Changed

- Typing ```` ``` ```` on an empty line makes a code block at once, without `Enter` or `Space`. Pick its language from the block's corner; ```` ```php ```` can no longer be typed as a shortcut.
- `Enter` in a code block always adds a code line. It no longer leaves the block on an empty last line or after two blank lines; use `Shift+↓`.

### Fixed

- A code block started with ```` ``` ```` right above or below another code block stays a block of its own instead of merging with it. Moving, duplicating or inserting lines next to it keeps the two blocks apart.

## [0.1.3] - 2026-12-01

### Fixed

- A code block keeps its syntax colours after `Ctrl+L` selects a line in it, or after `Ctrl+C` with nothing selected copies a code line.

## [0.1.2] - 2026-11-30

### Fixed

- In a code block, `Ctrl+L` selects only the line with the caret, and pressing it again adds the next line. Before, it selected the whole block.
- Pasting copied code into a code block no longer adds a small box inside the block. Code pasted into a code block comes in as plain text.
- In a code block, the line keys act on the caret's line: copy and cut with nothing selected, move, duplicate and indent line. `Ctrl+Enter` adds an empty code line instead of splitting the block.

## [0.1.1] - 2026-11-30

### Fixed

- An empty item in a check list no longer draws its checkbox on top of the next item's. Empty items in bulleted, dashed and numbered lists keep their own line too.

## [0.1.0] - 2026-11-30

First release of Notelet for Windows.

### Added

- Notes in the style of iPhone Notes: Title, Heading and Body styles, bulleted, dashed, numbered and check lists, block quotes, pinned notes, Recently Deleted, and light and dark themes. In a narrow window Notelet switches to the iPhone layout.
- A Sprints note (`Alt+S`) with every sprint and a Backlog: a points donut, goals per sprint and per month, drag-and-drop tasks, and a rich-text note for each task.
- Typing `->`, `==>`, `<=`, `--` or `...` gives →, ⇒, ≤, — and …; `# `, `- ` and ```` ``` ```` start a heading, a list or a code block. Ctrl+Z right after gives back what you typed.
- Code blocks with a language picker for syntax colours and a copy button.
- Find in the note (`Ctrl+F`) and search across notes (`Ctrl+Shift+F`).
- A shortcut for every button, listed with `Ctrl+/`, and each one can be changed.
- Export and Import of every note, sprint, setting and shortcut as one backup file.
- Tray menu: the version, Open Notelet, Check for updates, Start with Windows, Help (What's new, Report a bug) and Quit Notelet. Notelet also checks for updates once a day and shows **Restart to update** when one is ready.

[Unreleased]: https://github.com/ttncode/notelet/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/ttncode/notelet/compare/v0.4.3...v0.5.0
[0.4.3]: https://github.com/ttncode/notelet/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/ttncode/notelet/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/ttncode/notelet/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/ttncode/notelet/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/ttncode/notelet/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/ttncode/notelet/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/ttncode/notelet/compare/v0.1.3...v0.2.0
[0.1.3]: https://github.com/ttncode/notelet/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/ttncode/notelet/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/ttncode/notelet/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/ttncode/notelet/releases/tag/v0.1.0
