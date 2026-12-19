import { MAX_QUOTE_CHARS, measure, normalizeSelection } from './quote'

/** What `$.ui.selection()` answers, reduced to the fields used here. */
export type RawSelection = { text: string; requestId?: string } | undefined

/** An immutable capture of one actionable selection, as the panel shows it. */
export type Snapshot = {
  readonly id: number
  readonly text: string
  readonly lines: number
  readonly chars: number
  readonly isTooLarge: boolean
}

/** Polls a value must stay unchanged before it is offered. */
export const STABLE_POLLS = 2

/** Polls after the panel appears or disappears whose changes are ignored. */
export const SETTLE_POLLS = 2

/**
 * Turns polled selections into at most one actionable snapshot.
 *
 * Observed behaviour of `$.ui.selection()` this is built around:
 * - It answers the selection while the mouse is still dragging, so a value is
 *   offered only once it has stayed the same for STABLE_POLLS polls.
 * - It keeps answering the last selection after the highlight is gone, so a
 *   value is offered once per change: a quoted or dismissed one stays hidden
 *   until the poll sees another value. Selecting the same text again passes
 *   through other values while dragging, so it is offered again.
 * - When the panel appears or disappears the transcript can shift by a row
 *   while the highlight stays on the same screen cells, and the reported text
 *   then changes without the user doing anything. Changes seen within
 *   SETTLE_POLLS polls after such a layout change are absorbed, so the panel
 *   keeps the text the user actually selected.
 *
 * Each snapshot gets a fresh id, and an action naming a stale or already used
 * id does nothing: the guard against double clicks and stale panels.
 */
export class SelectionTracker {
  private lastKey: string | undefined
  private stablePolls = 0
  private settlePolls = 0
  private nextId = 1
  current: Snapshot | undefined

  /** Feeds one poll result; true when the visible snapshot changed. */
  observe(selection: RawSelection): boolean {
    const key = selection === undefined ? undefined : `${selection.requestId ?? ''}\u0000${selection.text}`
    const isChanged = key !== this.lastKey
    const isSettling = this.settlePolls > 0
    if (isSettling) this.settlePolls--
    this.lastKey = key

    if (selection === undefined) {
      this.stablePolls = 0

      return this.setCurrent(undefined)
    }
    if (isChanged && isSettling) {
      // Treated as the layout shift, not as a new selection: never offered.
      this.stablePolls = STABLE_POLLS + 1

      return false
    }

    this.stablePolls = isChanged ? 1 : this.stablePolls + 1
    if (this.stablePolls !== STABLE_POLLS) return false

    return this.setCurrent(this.capture(selection.text))
  }

  /** Hands over the snapshot `id` once and hides it; undefined when stale. */
  take(id: number): Snapshot | undefined {
    const snapshot = this.current
    if (snapshot === undefined || snapshot.id !== id) return undefined
    this.setCurrent(undefined)

    return snapshot
  }

  /** Hides the current snapshot; the same selection is not offered again. */
  hide(): boolean {
    return this.setCurrent(undefined)
  }

  private setCurrent(next: Snapshot | undefined): boolean {
    const previous = this.current
    this.current = next
    // Appearing or disappearing changes the band's height; a replacement
    // keeps it, so only those two start a settle period.
    if ((previous === undefined) !== (next === undefined)) this.settlePolls = SETTLE_POLLS

    return previous !== next
  }

  private capture(raw: string): Snapshot | undefined {
    const text = normalizeSelection(raw)
    if (text === '') return undefined
    const { lines, chars } = measure(text)

    return { id: this.nextId++, text, lines, chars, isTooLarge: chars > MAX_QUOTE_CHARS }
  }
}
