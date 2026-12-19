import { describe, expect, test } from 'claude-code/testing'

import { SelectionTracker, SETTLE_POLLS, STABLE_POLLS } from './selection'

function feed(tracker: SelectionTracker, text: string | undefined, polls: number): void {
  for (let i = 0; i < polls; i++) tracker.observe(text === undefined ? undefined : { text })
}

describe('SelectionTracker', () => {
  test('offers a selection once it is stable', () => {
    const tracker = new SelectionTracker()
    tracker.observe({ text: 'hello' })
    expect(tracker.current).toBeUndefined()
    feed(tracker, 'hello', STABLE_POLLS - 1)
    expect(tracker.current?.text).toBe('hello')
  })

  test('an in-progress drag is not offered until it stops changing', () => {
    const tracker = new SelectionTracker()
    for (const partial of ['S', 'St', 'Sto', 'Stor', 'Store']) tracker.observe({ text: partial })
    expect(tracker.current).toBeUndefined()
    feed(tracker, 'Store', STABLE_POLLS)
    expect(tracker.current?.text).toBe('Store')
  })

  test('a text change right after the panel appears is the layout shift, not a new selection', () => {
    const tracker = new SelectionTracker()
    feed(tracker, 'Store the state in S3.', STABLE_POLLS)
    const shown = tracker.current
    expect(shown?.text).toBe('Store the state in S3.')

    feed(tracker, 'Enable bucket versioni', 10)
    expect(tracker.current).toBe(shown)
  })

  test('a new selection within the settle period is taken for the layout shift', () => {
    const tracker = new SelectionTracker()
    feed(tracker, 'first', STABLE_POLLS)
    feed(tracker, 'second', STABLE_POLLS + 5)
    expect(tracker.current?.text).toBe('first')
  })

  test('a new selection after the settle period replaces the panel', () => {
    const tracker = new SelectionTracker()
    feed(tracker, 'first', STABLE_POLLS + SETTLE_POLLS)
    feed(tracker, 'second', STABLE_POLLS)
    expect(tracker.current?.text).toBe('second')
  })

  test('a cleared selection hides the panel at once, even while settling', () => {
    const tracker = new SelectionTracker()
    feed(tracker, 'x', STABLE_POLLS)
    expect(tracker.observe(undefined)).toBe(true)
    expect(tracker.current).toBeUndefined()
  })

  test('take hands over a snapshot once; stale and repeated ids get nothing', () => {
    const tracker = new SelectionTracker()
    feed(tracker, 'once', STABLE_POLLS)
    const id = tracker.current?.id ?? -1
    expect(tracker.take(id + 1)).toBeUndefined()
    expect(tracker.take(id)?.text).toBe('once')
    expect(tracker.take(id)).toBeUndefined()
  })

  test('a quoted selection that the API keeps answering is not offered again', () => {
    const tracker = new SelectionTracker()
    feed(tracker, 'same', STABLE_POLLS)
    tracker.take(tracker.current?.id ?? -1)
    feed(tracker, 'same', 20)
    expect(tracker.current).toBeUndefined()
  })

  test('selecting identical text again is offered again, with a new id', () => {
    const tracker = new SelectionTracker()
    feed(tracker, 'same', STABLE_POLLS)
    const first = tracker.current?.id ?? -1
    tracker.take(first)
    feed(tracker, 'same', SETTLE_POLLS + 1)
    for (const partial of ['s', 'sa', 'sam']) tracker.observe({ text: partial })
    feed(tracker, 'same', STABLE_POLLS)
    expect(tracker.current?.text).toBe('same')
    expect(tracker.current?.id).not.toBe(first)
  })

  test('the same text in another transcript row is a different selection', () => {
    const tracker = new SelectionTracker()
    for (let i = 0; i < STABLE_POLLS; i++) tracker.observe({ text: 'ok', requestId: 'a' })
    tracker.take(tracker.current?.id ?? -1)
    for (let i = 0; i < SETTLE_POLLS; i++) tracker.observe({ text: 'ok', requestId: 'a' })
    for (let i = 0; i < STABLE_POLLS; i++) tracker.observe({ text: 'ok', requestId: 'b' })
    expect(tracker.current?.text).toBe('ok')
  })

  test('whitespace-only selections are never offered', () => {
    const tracker = new SelectionTracker()
    feed(tracker, ' \n\t ', 5)
    expect(tracker.current).toBeUndefined()
  })

  test('the snapshot counts lines and characters of the normalized text', () => {
    const tracker = new SelectionTracker()
    feed(tracker, '\r\nab  \r\ncd\r\n', STABLE_POLLS)
    expect(tracker.current).toMatchObject({ text: 'ab\ncd', lines: 2, chars: 5, isTooLarge: false })
  })
})
