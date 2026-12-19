# Feasibility: quoting a mouse selection from a Mod

Investigated against Claude Code 2.1.353 on Linux, fullscreen mode (`"tui": "fullscreen"`), in the Rex terminal.

Sources:

- **Types**: the Mod API declarations the CLI writes to `.claude-plugin/types/claude-code/index.d.ts` on load.
- **Live**: an interactive `claude --plugin-dir .` session in a Rex tab, driven by real SGR mouse reports (the bytes a terminal sends for a press, a drag and a release) and read back with `rex capture`.
- **Kit**: `claude plugin test` with `claude-code/testing`.
- **Prior art**: [ivanzoid/cc-quick-reply-mod](https://github.com/ivanzoid/cc-quick-reply-mod). It has no license file, so it was read for API usage only and no code was taken from it. It triggers quoting from a typed `>`, which this project does not do.

## Capabilities

| Capability | Verified API | Evidence | Limitations | Decision |
| --- | --- | --- | --- | --- |
| Read the selection | `$.ui.selection()` returns `{ text, requestId? } \| undefined` | VERIFIED: Types, Live | `undefined` outside fullscreen and in `-p` | Use it |
| Text form | `text` is "what a copy would take, wrapped rows joined back into their lines" | VERIFIED: Types. Live: 3 selected rows gave `3 lines · 116 chars` | Terminal padding may remain at line ends | Strip trailing whitespace per line, strip control characters |
| Selection identity | Only `requestId` (transcript row id). There is no selection id and there are no coordinates | VERIFIED: Types | `requestId` is absent for multi-row selections | Key on `requestId + text`, and give every snapshot its own id |
| Selection change event | None. `ui.pointer` fires only for backdrop clicks of a theme | VERIFIED: Types (event list) | | Poll every 150 ms with `$.clock.every`, one call in flight at a time |
| Stale data after deselect | The last selection is kept "until they select again, dismiss it, or their next prompt or command has run" | VERIFIED: Types | Clearing the highlight cannot be detected | Offer each value once. A quoted or dismissed value stays hidden until the value changes |
| In-progress drag | The selection is reported while the button is still held | VERIFIED: Live (`7 chars` mid-drag, `15 chars` after release) | | Offer a value only after it is unchanged for 2 polls |
| Layout shift | When the panel appears in an overflowing transcript, content moves up one row, the highlight stays on the same screen cells, and the reported text changes | VERIFIED: Live (`Store the state in S3.` became `Enable bucket versioni`) | Looks like engine behavior | Ignore changes for 2 polls after the panel appears or disappears. Re-verified live: the correct text was inserted |
| Click keeps the selection | "A key or a click takes the highlight down before a press runs, so the answer stays what the person last selected" | VERIFIED: Types, Live | | The press quotes the snapshot the panel shows, guarded by its id |
| Panel above the prompt | `ui.render` on `{ component: 'AbovePrompt' }` with `Box`, `Text`, `Button` from `$.ui.resolve(e)` | VERIFIED: Types, Kit, Live | `hasSurvey` must yield | Native elements, `variant="primary"`, `role="dismiss"` |
| Button clicks | `onPress` | VERIFIED: Live (Quote and × each worked on one click) | Once, the first click on × only focused the band, probably when the tab gained focus | Documented as a limitation |
| Read the draft | `$.prompt.read()` gives `{ text, cursor }` | VERIFIED: Types, Live | | Read it at press time |
| Update the draft | `$.prompt.fill({ text, mode: 'append' })` | VERIFIED: Types, Live | Fails with `dialog` while a dialog holds the keys | Append only, never replace. A refusal shows a toast |
| Caret | `fill` puts the caret at the end for `append`; `cursor` is optional | VERIFIED: Live: typed text landed after the blank line | | Default caret |
| Focus back to the prompt | No API for it. `$.ui.focus` targets only `Pane`/`AbovePrompt` elements | VERIFIED: Types. Live: typing after Quote went to the prompt | | Nothing to do |
| Non-text draft content | Pasted-text chips and images are not described in `PromptBox` | VERIFIED: Live, a `[Pasted text #1 +30 lines]` chip stayed a chip after a quote was appended. UNVERIFIED: whether it still expands on submit, and images | Not tested with images | Append mode, so the plugin never rewrites existing content |
| Cleanup and `/clear` | `every` timers stop on module reload; `/clear` raises `session.end` and `session.load` but no new `session.start` | VERIFIED: Types, Kit, Live debug log (0.1.0 stopped polling after `/clear`) | | Cancel the timer in `session.end`, restart it in `session.load` and on the first panel draw |
| Idle cost | | VERIFIED: Live, 60 s idle: 0.26 CPU-s with the plugin, 0.11 CPU-s in a session without it | | Acceptable |

## Not possible or not verified

- VERIFIED (reported by the user, and confirmed by the debug log of one session): real mouse selection in Rex works. Automated live checks used synthetic SGR mouse reports.
- UNVERIFIED: terminals other than Rex.
- A selection made within about 300 ms after the panel appears is taken for the layout shift and ignored. HYPOTHESIS: a selection made inside the prompt box is offered too, because it carries no `requestId` (the same as a multi-row transcript selection). Not tested.
