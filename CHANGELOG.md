# Changelog

## Unreleased

## 0.1.1

### Fixed

- The panel stopped appearing after `/clear`. `/clear` raises `session.end` and `session.load` but no new `session.start`, so polling stopped and never restarted. Polling now restarts on `session.load` and on the first draw of the panel.

## 0.1.0

### Added

- A contextual panel above the prompt that offers to quote the current mouse selection.
- Quote formatting: a Markdown blockquote for one line, `<quote>` delimiters for several lines, and a per-line blockquote when the text contains a delimiter.
- Draft composition that only appends, with exactly one blank line before each quote.
- Selection tracking that handles in-progress drags, stale selections, layout shifts and duplicate clicks.
