# Changelog

All notable changes to Notelet are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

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

[Unreleased]: https://github.com/ttncode/notelet/compare/v0.1.3...HEAD
[0.1.3]: https://github.com/ttncode/notelet/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/ttncode/notelet/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/ttncode/notelet/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/ttncode/notelet/releases/tag/v0.1.0
