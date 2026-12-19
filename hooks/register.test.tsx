import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

// The hooks registered by each test stand for the engine beneath the plugin:
// the mouse selection, the prompt box and the session. Only those boundaries
// are simulated; the plugin's own hooks, timer and panel run as shipped.

const BAND = {
  plugin: 'cc-quote',
  surface: 'terminal',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

type Selected = { text: string; requestId?: string } | undefined

function world(on: On) {
  const clock = mock.clock(on)
  const state = { selection: undefined as Selected, draft: '', fills: 0, polls: 0 }

  on('ui.selection', () => {
    state.polls++

    return { value: state.selection }
  })
  on('prompt.read', () => ({ value: { text: state.draft, cursor: state.draft.length } }))
  on('prompt.fill', (_, e) => {
    state.fills++
    state.draft = e.mode === 'append' ? state.draft + e.text : e.text

    return { isFilled: true }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  return { clock, state }
}

const START = { cwd: '/', surface: 'terminal', isInteractive: true } as const

test('no selection, no panel', async ($, on) => {
  const { clock } = world(on)
  await $.session.start(START)
  await clock.advance(1_000)

  const ui = await $.ui.mount(BAND)
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

test('a selection shows the panel and Quote appends it to the draft', async ($, on) => {
  const { clock, state } = world(on)
  await $.session.start(START)
  state.selection = { text: 'Use Terraform instead of Pulumi.', requestId: 'r1' }
  await clock.advance(400)

  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text', text: /32 chars/ }))?.text).toBe('❝ 32 chars')
  await ui.press({ key: 'quote' })
  await clock.settle()

  expect(state.draft).toBe('> Use Terraform instead of Pulumi.\n\n')
  expect(state.fills).toBe(1)
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

test('a multiline selection is counted and quoted with delimiters', async ($, on) => {
  const { clock, state } = world(on)
  await $.session.start(START)
  state.selection = { text: 'one\ntwo\nthree' }
  await clock.advance(400)

  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text', text: /lines/ }))?.text).toBe('❝ 3 lines · 13 chars')
  await ui.press({ key: 'quote' })
  await clock.settle()

  expect(state.draft).toBe('<quote>\none\ntwo\nthree\n</quote>\n\n')
  await ui.unmount()
})

test('the draft is read at press time, so text typed after the selection is kept', async ($, on) => {
  const { clock, state } = world(on)
  await $.session.start(START)
  state.selection = { text: 'x' }
  await clock.advance(400)
  state.draft = '> earlier\n\nmy comment'

  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'quote' })
  await clock.settle()

  expect(state.draft).toBe('> earlier\n\nmy comment\n\n> x\n\n')
  await ui.unmount()
})

test('a double click inserts once', async ($, on) => {
  const { clock, state } = world(on)
  await $.session.start(START)
  state.selection = { text: 'once' }
  await clock.advance(400)

  const ui = await $.ui.mount(BAND)
  await Promise.allSettled([ui.press({ key: 'quote' }), ui.press({ key: 'quote' })])
  await clock.settle()

  expect(state.fills).toBe(1)
  expect(state.draft).toBe('> once\n\n')
  await ui.unmount()
})

test('a stale selection stays hidden after quoting, until the selection changes', async ($, on) => {
  const { clock, state } = world(on)
  await $.session.start(START)
  state.selection = { text: 'same' }
  await clock.advance(400)

  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'quote' })
  await clock.advance(1_000)
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()

  state.selection = undefined
  await clock.advance(400)
  state.selection = { text: 'same' }
  await clock.advance(400)

  const again = await $.ui.mount(BAND)
  await again.press({ key: 'quote' })
  await clock.settle()
  expect(state.draft).toBe('> same\n\n> same\n\n')
  await again.unmount()
})

test('a changed selection replaces the panel; the new text is quoted', async ($, on) => {
  const { clock, state } = world(on)
  await $.session.start(START)
  state.selection = { text: 'first' }
  await clock.advance(800)
  state.selection = { text: 'second one' }
  await clock.advance(400)

  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text', text: /chars/ }))?.text).toBe('❝ 10 chars')
  await ui.press({ key: 'quote' })
  await clock.settle()

  expect(state.draft).toBe('> second one\n\n')
  await ui.unmount()
})

test('a cleared selection hides the panel', async ($, on) => {
  const { clock, state } = world(on)
  await $.session.start(START)
  state.selection = { text: 'gone soon' }
  await clock.advance(400)
  state.selection = undefined
  await clock.advance(400)

  const ui = await $.ui.mount(BAND)
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

test('whitespace-only selections are not offered', async ($, on) => {
  const { clock, state } = world(on)
  await $.session.start(START)
  state.selection = { text: '  \n \t\n' }
  await clock.advance(400)

  const ui = await $.ui.mount(BAND)
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

test('dismiss hides the panel and leaves the draft untouched', async ($, on) => {
  const { clock, state } = world(on)
  await $.session.start(START)
  state.draft = 'keep me\n'
  state.selection = { text: 'not wanted' }
  await clock.advance(400)

  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'dismiss' })
  await clock.advance(1_000)

  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  expect(state.draft).toBe('keep me\n')
  expect(state.fills).toBe(0)
  await ui.unmount()
})

test('an oversized selection offers no Quote button', async ($, on) => {
  const { clock, state } = world(on)
  await $.session.start(START)
  state.selection = { text: 'y'.repeat(60_000) }
  await clock.advance(400)

  const ui = await $.ui.mount(BAND)
  expect(await ui.find({ key: 'quote' })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /too large/ }))?.text).toBe('❝ 60000 chars · too large to quote')
  await ui.unmount()
})

test('the panel yields to a survey', async ($, on) => {
  const { clock, state } = world(on)
  await $.session.start(START)
  state.selection = { text: 'x' }
  await clock.advance(400)

  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, hasSurvey: true } })
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

test('submitting the prompt hides a pending panel', async ($, on) => {
  const { clock, state } = world(on)
  on('prompt.submit', (_, e) => ({ text: e.text }))
  await $.session.start(START)
  state.selection = { text: 'pending' }
  await clock.advance(400)

  await $.prompt.submit({ text: 'hello', wait: true, origin: { kind: 'composer' } })
  await clock.advance(1_000)

  const ui = await $.ui.mount(BAND)
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

test('polls at a fixed interval and stops when the session ends', async ($, on) => {
  const { clock, state } = world(on)
  on('session.end', () => ({ sessionId: 'test' }))
  await $.session.start(START)
  await clock.advance(1_000)
  expect(state.polls).toBe(6)

  await $.session.end({ reason: 'other', sessionId: 'test', resume: { id: 'test' } })
  await clock.advance(1_000)
  expect(state.polls).toBe(6)
})

test('polling resumes after /clear, which raises session.end and session.load but no session.start', async ($, on) => {
  const { clock, state } = world(on)
  on('session.end', () => ({ sessionId: 'old' }))
  on('session.load', () => ({ skip: 'the test stands for the engine' }))
  await $.session.start(START)
  await $.session.end({ reason: 'clear', sessionId: 'old', resume: { id: 'old' } })
  await $.session.load({ messages: [] })

  state.selection = { text: 'after clear' }
  await clock.advance(400)

  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'quote' })
  await clock.settle()
  expect(state.draft).toBe('> after clear\n\n')
  await ui.unmount()
})

test('the first draw starts polling when no session event did', async ($, on) => {
  const { clock, state } = world(on)
  const first = await $.ui.mount(BAND)
  await first.unmount()

  state.selection = { text: 'no start event' }
  await clock.advance(400)

  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text', text: /chars/ }))?.text).toBe('❝ 14 chars')
  await ui.unmount()
})
