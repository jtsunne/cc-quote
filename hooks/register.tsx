import type { EngineInterface, Register, Timer } from 'claude-code'

import { appendixFor, formatQuote } from './quote'
import { SelectionTracker } from './selection'

// The Mod API raises no event when the mouse selection changes, so the
// selection is polled. One call per period, skipped while the previous one is
// still in flight; the panel is redrawn only when the snapshot changes.
const POLL_MS = 150

// Module state lives for one load of the module: a reload or a new session
// starts empty, and nothing is persisted.
const tracker = new SelectionTracker()
let poller: Timer | undefined
let isPolling = false

async function poll($: EngineInterface): Promise<void> {
  if (isPolling) return
  isPolling = true
  try {
    if (tracker.observe(await $.ui.selection())) $.ui.invalidate('ui.render')
  } catch {
    // A refused or failed read counts as no change; the next period retries.
  } finally {
    isPolling = false
  }
}

function startPolling($: EngineInterface): void {
  poller?.cancel()
  poller = $.clock.every(POLL_MS, () => void poll($))
}

// `/clear` raises session.end and session.load but no new mod session.start,
// so polling is also (re)started from session.load and from the first draw.
function ensurePolling($: EngineInterface): void {
  if (poller === undefined) startPolling($)
}

function hide($: EngineInterface): void {
  if (tracker.hide()) $.ui.invalidate('ui.render')
}

function dismiss($: EngineInterface, id: number): void {
  if (tracker.take(id) !== undefined) $.ui.invalidate('ui.render')
}

async function quote($: EngineInterface, id: number): Promise<void> {
  const snapshot = tracker.take(id)
  if (snapshot === undefined) return
  $.ui.invalidate('ui.render')

  const block = formatQuote(snapshot.text)
  if (block === '') return

  // Read the draft at press time and append, never replace: whatever the box
  // holds (typed text, pasted-content chips, images) stays untouched.
  const draft = await $.prompt.read()
  const filled = await $.prompt.fill({ text: appendixFor(draft.text, block), mode: 'append' })
  if (!filled.isFilled) {
    const hint = filled.refusal === 'dialog' ? ' Close the open dialog and select the text again.' : ''
    $.ui.toast(`cc-quote: the prompt did not accept the quote.${hint}`)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    startPolling($)

    return result
  })

  on('session.end', (_, e, next) => {
    poller?.cancel()
    poller = undefined

    return next(e)
  })

  // Clearing, resuming or rewinding the conversation drops a pending panel.
  on('session.load', ($, e, next) => {
    hide($)
    ensurePolling($)

    return next(e)
  })

  on('prompt.submit', ($, e, next) => {
    hide($)

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    ensurePolling($)
    const snapshot = tracker.current
    if (snapshot === undefined || e.props.hasSurvey) return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    const id = snapshot.id
    const size = snapshot.lines > 1 ? `${snapshot.lines} lines · ${snapshot.chars} chars` : `${snapshot.chars} chars`

    return (
      <Box gap="sm" justifyContent="space-between">
        <Text dimColor wrap="truncate-end">
          {snapshot.isTooLarge ? `❝ ${size} · too large to quote` : `❝ ${size}`}
        </Text>
        <Box gap="sm">
          {!snapshot.isTooLarge && (
            <Button key="quote" variant="primary" onPress={() => quote($, id)}>
              + Quote
            </Button>
          )}
          <Button key="dismiss" role="dismiss" label="×" onPress={() => dismiss($, id)} />
        </Box>
      </Box>
    )
  })
}
