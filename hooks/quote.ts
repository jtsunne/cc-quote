/**
 * Pure quote formatting and draft composition. Nothing here touches the
 * Claude Code API, so it can be reused by another integration.
 */

/** Selections longer than this are not offered for quoting. */
export const MAX_QUOTE_CHARS = 50_000

// CSI and OSC escape sequences, then any remaining C0/C1 control character
// except tab and newline. A terminal copy should not carry these, but a
// selection over raw tool output can.
const ESCAPE_SEQUENCE = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?/g
const CONTROL_CHARACTER = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g
const QUOTE_DELIMITER = /<\/?quote\b/i

/**
 * The selection as clean lines: LF line endings, no control characters, no
 * trailing whitespace on a line (terminal padding), no leading or trailing
 * blank lines. Indentation of the first non-blank line is kept.
 */
export function normalizeSelection(text: string): string {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .replace(ESCAPE_SEQUENCE, '')
    .replace(CONTROL_CHARACTER, '')
    .split('\n')
    .map(line => line.trimEnd())

  let start = 0
  let end = lines.length
  while (start < end && lines[start] === '') start++
  while (end > start && lines[end - 1] === '') end--

  return lines.slice(start, end).join('\n')
}

/** Counts user-perceived size: lines and Unicode code points. */
export function measure(text: string): { lines: number; chars: number } {
  return { lines: text === '' ? 0 : text.split('\n').length, chars: [...text].length }
}

/**
 * The normalized selection as a quotation block, without trailing newline:
 * `> line` for one line, `<quote>` delimiters for several, and `> ` on every
 * line when the text itself contains a quote delimiter that would end the
 * block early. Returns '' for an empty or whitespace-only selection.
 */
export function formatQuote(selection: string): string {
  const text = normalizeSelection(selection)
  if (text === '') return ''

  const lines = text.split('\n')
  if (lines.length === 1) return `> ${text}`
  if (QUOTE_DELIMITER.test(text)) {
    return lines.map(line => (line === '' ? '>' : `> ${line}`)).join('\n')
  }

  return `<quote>\n${text}\n</quote>`
}

/**
 * What to append to `draft` so the quote starts after exactly one blank line,
 * followed by a blank line for the reply. Never rewrites the draft: blank
 * lines the user already left are kept, and only missing newlines are added.
 */
export function appendixFor(draft: string, quote: string): string {
  let separator = '\n\n'
  if (draft === '' || draft.endsWith('\n\n')) separator = ''
  else if (draft.endsWith('\n')) separator = '\n'

  return `${separator}${quote}\n\n`
}
