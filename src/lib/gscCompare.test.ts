import { describe, it, expect } from 'vitest'
import { AGREE_WITHIN, compactCount, compareCell, gscIndex, gscKey, summarizeCompare, toSiteGsc } from './gscCompare'
import type { GscRow } from '../../api/_lib/gsc.js'

const r = (query: string, country: string, position: number, clicks = 0, impressions = 0): GscRow =>
  ({ query, country, position, clicks, impressions })

describe('gscIndex', () => {
  it('finds a row by an Ahrefs keyword that differs only in case and spacing', () => {
    const index = gscIndex([r('rooster bet', 'AU', 1.2, 274, 689)])
    expect(index.get(gscKey('Rooster  Bet ', 'AU'))?.clicks).toBe(274)
  })

  it('keeps countries apart', () => {
    const index = gscIndex([r('rooster bet', 'AU', 1.2), r('rooster bet', 'CA', 2.5)])
    expect(index.get(gscKey('rooster bet', 'CA'))?.position).toBe(2.5)
    expect(index.get(gscKey('rooster bet', 'NZ'))).toBeUndefined()
  })
})

describe('compareCell', () => {
  const g = (position: number) => r('k', 'AU', position)

  it('agrees when the positions are within 3 of each other', () => {
    expect(AGREE_WITHIN).toBe(3)
    expect(compareCell('2', g(5)).kind).toBe('agree')
    expect(compareCell('5', g(2)).kind).toBe('agree')
    expect(compareCell('1', g(1.2)).kind).toBe('agree')
  })

  it('differs when they are more than 3 apart', () => {
    expect(compareCell('2', g(5.1)).kind).toBe('differ')
    expect(compareCell('9', g(2)).kind).toBe('differ')
  })

  it('agrees when Ahrefs says not on page 1 and Google is worse than 10', () => {
    expect(compareCell('NR', g(10.4)).kind).toBe('agree')
    expect(compareCell('Not ranking', g(35)).kind).toBe('agree')
  })

  it('differs when Ahrefs says not on page 1 but Google is on page 1', () => {
    expect(compareCell('NR', g(10)).kind).toBe('differ')
    expect(compareCell('NR', g(3.2)).kind).toBe('differ')
  })

  it('is no-google when Google has no row, and carries no Google figure', () => {
    expect(compareCell('3', undefined)).toEqual({ kind: 'no-google', google: null })
  })

  it('is no-ahrefs when the Ahrefs cell has no position', () => {
    expect(compareCell('', g(2)).kind).toBe('no-ahrefs')
  })

  it('carries the Google row it compared against', () => {
    const row = g(4)
    expect(compareCell('3', row).google).toBe(row)
  })
})

describe('compactCount', () => {
  it('keeps numbers under a thousand as they are', () => {
    expect(compactCount(0)).toBe('0')
    expect(compactCount(300)).toBe('300')
    expect(compactCount(999)).toBe('999')
  })

  it('shortens thousands and millions to one decimal at most', () => {
    expect(compactCount(1000)).toBe('1K')
    expect(compactCount(1234)).toBe('1.2K')
    expect(compactCount(12_345)).toBe('12K')
    expect(compactCount(1_250_000)).toBe('1.3M')
  })
})

describe('summarizeCompare', () => {
  it('counts each kind and takes the percent over comparable cells only', () => {
    const s = summarizeCompare([
      { kind: 'agree', google: null },
      { kind: 'agree', google: null },
      { kind: 'differ', google: null },
      { kind: 'no-google', google: null },
      { kind: 'no-ahrefs', google: null },
    ])
    expect(s).toEqual({ agree: 2, differ: 1, noGoogle: 1, comparable: 3, percent: 67 })
  })

  it('has no percent when nothing is comparable', () => {
    expect(summarizeCompare([{ kind: 'no-google', google: null }]).percent).toBeNull()
    expect(summarizeCompare([]).percent).toBeNull()
  })
})

describe('toSiteGsc', () => {
  it('is missing when the site is not in the connected account', () => {
    expect(toSiteGsc({ ok: true, property: null })).toEqual({ state: 'missing' })
  })

  it('is ready with an index and the data date', () => {
    const s = toSiteGsc({ ok: true, property: 'sc-domain:roosters.bet', dataUpTo: '2026-11-28', rows: [r('rooster bet', 'AU', 1.2)] })
    expect(s.state).toBe('ready')
    if (s.state !== 'ready') return
    expect(s.dataUpTo).toBe('2026-11-28')
    expect(s.index.get(gscKey('rooster bet', 'AU'))?.position).toBe(1.2)
  })

  it('carries whether Google cut the list', () => {
    const cut = toSiteGsc({ ok: true, property: 'sc-domain:big.com', dataUpTo: '2026-11-28', truncated: true, rows: [] })
    const whole = toSiteGsc({ ok: true, property: 'sc-domain:x.com', dataUpTo: '2026-11-28', rows: [] })
    expect(cut.state === 'ready' && cut.truncated).toBe(true)
    expect(whole.state === 'ready' && whole.truncated).toBe(false)
  })

  it('is ready and empty when the site had no searches', () => {
    const s = toSiteGsc({ ok: true, property: 'sc-domain:x.com', dataUpTo: null, rows: [] })
    expect(s.state === 'ready' && s.index.size).toBe(0)
  })

  it('passes the connection codes through', () => {
    expect(toSiteGsc({ ok: false, code: 'not_connected', error: '' })).toEqual({ state: 'not_connected' })
    expect(toSiteGsc({ ok: false, code: 'reconnect', error: '' })).toEqual({ state: 'reconnect' })
  })

  it('keeps the server wording for other errors', () => {
    expect(toSiteGsc({ ok: false, error: 'Google Search Console did not answer. Try again in a minute.' }))
      .toEqual({ state: 'error', message: 'Google Search Console did not answer. Try again in a minute.' })
  })
})
