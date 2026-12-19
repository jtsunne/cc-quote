# cc-quote

Quote selected text and compose inline replies directly in Claude Code.

cc-quote is a Claude Code mod. You select any text in the conversation with the mouse, and a small panel appears above the prompt. Click **+ Quote** and the selection is added to your draft as a quotation. Type your comment under it, select the next fragment, and repeat. When the reply is ready, send it as usual. It works much like replying inline to an email.

## Features

- A contextual panel above the prompt: `❝ 3 lines · 116 chars   [ + Quote ] [ × ]`, shown only while there is a selection to act on.
- Quotes any text you can select in the transcript, including text from older responses. You never need message numbers.
- Puts a single line in a Markdown blockquote and multiple lines in `<quote>` delimiters.
- Appends to the draft and never rewrites it. Your comments, your spacing and pasted-text chips stay as they are.
- Leaves the caret on a fresh line after the quote, ready for your comment.
- Never sends a message. You submit with Enter as usual.

## Example

You select three fragments one after another and type a comment after each. The prompt then holds:

```text
> Use Terraform instead of Pulumi.

Agreed. Use our existing Terraform modules.

<quote>
Store the state in S3.
Enable bucket versioning.
</quote>

We already have this configuration.
Verify the existing infrastructure before proposing changes.

> Introduce ArgoCD.

Why? We already use FluxCD.
```

## Requirements

- Claude Code with Mod support (2.1.287 or later in the terminal). It was developed and tested on 2.1.353.
- **Fullscreen mode.** Claude Code reports mouse selections to mods only in [fullscreen rendering](https://code.claude.com/docs/en/fullscreen). Enable it with `/tui fullscreen` or with `"tui": "fullscreen"` in `~/.claude/settings.json`. In any other mode the panel never appears.
- A terminal with mouse reporting. No Nerd Font is needed.

## Terminal compatibility

cc-quote uses only the native Claude Code Mods API. It has no dependency on a specific terminal emulator or operating system.

It should work in any terminal where Claude Code fullscreen mode and its mouse selection work.

### Tested environments

| Terminal | Platform | Status |
| --- | --- | --- |
| Rex | Linux | Verified |

Other terminals are expected to work but have not been verified yet.

Known limitations from the Claude Code documentation:

- Fullscreen rendering is a [research preview](https://code.claude.com/docs/en/fullscreen#research-preview). It has been tested on common terminal emulators, but less common terminals or unusual configurations may show rendering issues.
- Fullscreen rendering is not supported in iTerm2 `tmux -CC` sessions.
- `CLAUDE_CODE_DISABLE_MOUSE=1` and `CLAUDE_CODE_DISABLE_MOUSE_CLICKS=1` turn off mouse selection in Claude Code, so the panel never appears.

Compatibility reports are welcome. If you have tested cc-quote in another terminal, please [open an issue](https://github.com/jtsunne/cc-quote/issues) with the terminal name and version, the operating system and the Claude Code version.

## Installation

Turn on fullscreen mode first (see Requirements). Then, at the prompt of a Claude Code terminal session:

```text
/plugin install cc-quote --marketplace jtsunne/cc-quote
```

Answer `y` to add the marketplace and choose a scope (user is the default). The mod is active right away. In new sessions it loads automatically.

Or from a shell:

```sh
claude plugin install cc-quote --marketplace jtsunne/cc-quote
```

To check that it is loaded, run `/plugin` and look for `cc-quote`. To remove it:

```sh
claude plugin uninstall cc-quote
```

### Local development

Load the mod from a checkout for one session only. Nothing is installed:

```sh
git clone https://github.com/jtsunne/cc-quote.git
claude --plugin-dir ./cc-quote
```

When you save a file in that folder, the running session reloads the mod.

## Usage

1. Select text in the conversation with the mouse.
2. When you release the button, the panel appears above the prompt.
3. Click **+ Quote** to append the selection to the draft, or **×** to dismiss the panel.
4. Type your comment, then select the next fragment.
5. Press Enter to send the draft when it is complete.

Formatting rules:

- One line gives `> text`. Several lines give `<quote>` and `</quote>` around the text.
- When the selection itself contains `<quote` or `</quote`, every line is prefixed with `> ` instead, so the block stays unambiguous.
- Line endings are normalized to LF. Terminal escape sequences, control characters and trailing whitespace at line ends are removed. Leading and trailing blank lines are dropped. Indentation, blank lines inside the text, Markdown and Unicode are kept.
- Exactly one blank line separates the quote from your existing draft. Blank lines you added yourself are kept.

## Privacy and permissions

What the mod uses, as reported by `claude plugin validate`:

- `$.ui.selection()` to read the current mouse selection
- `$.prompt.read()` and `$.prompt.fill()` to read the draft and append the quote
- `$.ui.resolve()`, `$.ui.invalidate()` and `$.ui.toast()` to draw the panel and report a failed insert
- `$.clock.every()` to poll the selection

The mod makes no network requests and runs no commands. It does not read files, environment variables or the clipboard. It keeps no logs, sends no telemetry and makes no model calls. Only the selection currently shown in the panel is held in memory, and only until you quote it, dismiss it or the session ends. Nothing is written to disk.

Claude Code's own auto-copy of selections to the clipboard is a separate setting (`/config`) and does not come from this mod.

## Development

```sh
claude plugin validate .           # manifest and hooks module checks
claude plugin test .               # runs hooks/*.test.ts(x)
npx -p typescript@5 tsc -p .       # strict type-check, see below
```

Layout:

- `hooks/quote.ts`: pure formatting and draft composition, with no Claude Code API
- `hooks/selection.ts`: the selection state machine (stability, stale data, layout shift)
- `hooks/register.tsx`: the Claude Code integration (polling, the panel, the prompt)
- `docs/feasibility.md`: what the Mod API offers and what was verified, with evidence

`tsc` needs the API declarations in `.claude-plugin/types/`. Claude Code writes them there when an interactive session loads the mod (`claude --plugin-dir .`), and the folder is git-ignored. CI runs `validate` and `test`, which need no Claude credentials. It does not type-check.

## Testing

Automated tests cover quote formatting, draft composition and the selection lifecycle: stability, stale data, layout shift, duplicate clicks, re-selection, dismissal, submission and cleanup. The tests run through the official `claude-code/testing` kit with a mocked clock, and only the engine boundaries are simulated: the selection, the prompt box and the session.

To check the real terminal behavior by hand:

1. Run `claude --plugin-dir .` in fullscreen mode.
2. Create some text, for example with `! printf 'one\ntwo\nthree\n'`.
3. Select `two` and click **+ Quote**. The prompt holds `> two` and a blank line.
4. Type a comment, select `one` through `three`, and click **+ Quote**. Your comment is kept and a `<quote>` block follows it.
5. Select something else and click **×**. The draft is unchanged.
6. Check that nothing was sent.

## Known limitations

- The panel works only in fullscreen mode.
- Claude Code has no event for selection changes, so the mod polls every 150 ms. The panel appears about 150 to 300 ms after the selection stops changing.
- When the panel appears, an overflowing transcript can move up one row under the still-highlighted cells. The mod ignores selection changes for about 300 ms after the panel appears or disappears, so a new selection made within that time is not picked up. Select again.
- The API keeps returning the last selection after its highlight is gone. If you select exactly the same text again without the poll seeing any other value in between (rare when dragging), the panel does not reappear.
- Selections over 50,000 characters are shown as too large and cannot be quoted.
- Pausing mid-drag for about 300 ms shows the panel for the partial selection. It updates when you finish.

## Troubleshooting

- **No panel appears.** Check that fullscreen mode is on (`"tui": "fullscreen"`), that the mod is loaded (`/plugin`), and that no survey or dialog is holding the band.
- **"the prompt did not accept the quote".** A dialog held the keyboard. Close it and select the text again.
- **The first click only focused the panel.** Click again. Some terminals use the first click after a window switch to focus the window.

## Credits

- [ivanzoid/cc-quick-reply-mod](https://github.com/ivanzoid/cc-quick-reply-mod) showed that quoting a mouse selection from a mod is possible. Its repository has no license, so no code was reused.
- [Plannotator](https://github.com/backnotprop/plannotator) was a UX reference for commenting on generated content.

## License

MIT. See [LICENSE](LICENSE).
