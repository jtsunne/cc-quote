import { describe, expect, test } from 'claude-code/testing'

import { appendixFor, formatQuote, measure, normalizeSelection } from './quote'

describe('formatQuote', () => {
  test('rejects empty and whitespace-only input', () => {
    expect(formatQuote('')).toBe('')
    expect(formatQuote('   \n\t\n  ')).toBe('')
    expect(formatQuote('\r\n\r\n')).toBe('')
  })

  test('single word and single sentence become a blockquote line', () => {
    expect(formatQuote('Terraform')).toBe('> Terraform')
    expect(formatQuote('Use Terraform instead of Pulumi.')).toBe('> Use Terraform instead of Pulumi.')
  })

  test('multiple lines use quote delimiters', () => {
    expect(formatQuote('Store the state in S3.\nEnable bucket versioning.')).toBe(
      '<quote>\nStore the state in S3.\nEnable bucket versioning.\n</quote>',
    )
  })

  test('keeps internal blank lines between paragraphs', () => {
    expect(formatQuote('First paragraph.\n\nSecond paragraph.')).toBe(
      '<quote>\nFirst paragraph.\n\nSecond paragraph.\n</quote>',
    )
  })

  test('drops leading and trailing blank lines only', () => {
    expect(formatQuote('\n\n  \nline one\nline two\n\n \n')).toBe('<quote>\nline one\nline two\n</quote>')
  })

  test('keeps indentation, including on the first line of code', () => {
    const code = '    if ok {\n        return nil\n    }'
    expect(formatQuote(code)).toBe(`<quote>\n${code}\n</quote>`)
    expect(formatQuote('  indented')).toBe('>   indented')
  })

  test('keeps nested Markdown blockquotes, lists and tables as data', () => {
    expect(formatQuote('> already quoted\n> > nested')).toBe('<quote>\n> already quoted\n> > nested\n</quote>')
    expect(formatQuote('- one\n  - two\n1. three')).toBe('<quote>\n- one\n  - two\n1. three\n</quote>')
    const table = '| a | b |\n|---|---|\n| 1 | 2 |'
    expect(formatQuote(table)).toBe(`<quote>\n${table}\n</quote>`)
  })

  test('keeps code fences as data', () => {
    const fenced = '```go\nfunc main() {}\n```'
    expect(formatQuote(fenced)).toBe(`<quote>\n${fenced}\n</quote>`)
  })

  test('keeps XML-like markup that is not a quote delimiter', () => {
    expect(formatQuote('<div>\n  <p>x</p>\n</div>')).toBe('<quote>\n<div>\n  <p>x</p>\n</div>\n</quote>')
    expect(formatQuote('<quotes>\nplural')).toBe('<quote>\n<quotes>\nplural\n</quote>')
  })

  test('falls back to per-line blockquote when the text holds a quote delimiter', () => {
    expect(formatQuote('a\n</quote>\nb')).toBe('> a\n> </quote>\n> b')
    expect(formatQuote('<QUOTE>\n\nx')).toBe('> <QUOTE>\n>\n> x')
    expect(formatQuote('only </quote> here')).toBe('> only </quote> here')
  })

  test('normalizes CRLF and CR line endings', () => {
    expect(formatQuote('one\r\ntwo\rthree')).toBe('<quote>\none\ntwo\nthree\n</quote>')
  })

  test('preserves Unicode, Cyrillic and emoji', () => {
    expect(formatQuote('Привет, мир')).toBe('> Привет, мир')
    expect(formatQuote('naïve café ✓\n日本語 🚀👍🏽')).toBe('<quote>\nnaïve café ✓\n日本語 🚀👍🏽\n</quote>')
  })

  test('strips terminal escape sequences and control characters', () => {
    expect(formatQuote('\u001b[31mred\u001b[0m text\u0007')).toBe('> red text')
    expect(formatQuote('a\u0000b\u001b]8;;http://x\u001b\\link\u001b]8;;\u001b\\')).toBe('> ablink')
    expect(formatQuote('tab\tkept')).toBe('> tab\tkept')
  })

  test('handles very long selections without altering them', () => {
    const long = 'x'.repeat(40_000)
    expect(formatQuote(long)).toBe(`> ${long}`)
    const many = Array.from({ length: 2_000 }, (_, i) => `line ${i}`).join('\n')
    expect(formatQuote(many)).toBe(`<quote>\n${many}\n</quote>`)
  })
})

describe('normalizeSelection and measure', () => {
  test('trims trailing terminal padding per line', () => {
    expect(normalizeSelection('a   \nb\t ')).toBe('a\nb')
  })

  test('counts lines and code points', () => {
    expect(measure('')).toEqual({ lines: 0, chars: 0 })
    expect(measure('ab\ncd')).toEqual({ lines: 2, chars: 5 })
    expect(measure('🚀я')).toEqual({ lines: 1, chars: 2 })
  })
})

describe('appendixFor', () => {
  const q = '> quote'

  test('empty draft: the quote alone, then a blank line', () => {
    expect(appendixFor('', q)).toBe('> quote\n\n')
  })

  test('draft without a trailing newline gets one blank line before', () => {
    expect(appendixFor('comment', q)).toBe('\n\n> quote\n\n')
  })

  test('draft ending with one newline gets one more', () => {
    expect(appendixFor('comment\n', q)).toBe('\n> quote\n\n')
  })

  test('draft ending with a blank line or more is appended to directly', () => {
    expect(appendixFor('comment\n\n', q)).toBe('> quote\n\n')
    expect(appendixFor('comment\n\n\n\n', q)).toBe('> quote\n\n')
  })

  test('composes the documented multi-quote draft, keeping comments exactly', () => {
    let draft = ''
    draft += appendixFor(draft, formatQuote('Use Terraform instead of Pulumi.'))
    draft += 'Agreed. Use our existing Terraform modules.'
    draft += appendixFor(draft, formatQuote('Store the state in S3.\nEnable bucket versioning.'))
    draft += 'We already have this configuration.\nVerify the existing infrastructure before proposing changes.'
    draft += appendixFor(draft, formatQuote('Introduce ArgoCD.'))
    draft += 'Why? We already use FluxCD.'

    expect(draft).toBe(
      [
        '> Use Terraform instead of Pulumi.',
        '',
        'Agreed. Use our existing Terraform modules.',
        '',
        '<quote>',
        'Store the state in S3.',
        'Enable bucket versioning.',
        '</quote>',
        '',
        'We already have this configuration.',
        'Verify the existing infrastructure before proposing changes.',
        '',
        '> Introduce ArgoCD.',
        '',
        'Why? We already use FluxCD.',
      ].join('\n'),
    )
  })

  test('consecutive quotes without comments stay one blank line apart', () => {
    let draft = ''
    draft += appendixFor(draft, '> a')
    draft += appendixFor(draft, '> b')
    expect(draft).toBe('> a\n\n> b\n\n')
  })

  test('never changes the existing draft, only adds after it', () => {
    const drafts = ['  spaced  ', 'x\n\n\n', '[Pasted text #1 +20 lines]', 'line\r\n']
    for (const draft of drafts) {
      const result = draft + appendixFor(draft, q)
      expect(result.startsWith(draft)).toBe(true)
      expect(result.endsWith('> quote\n\n')).toBe(true)
    }
  })
})
