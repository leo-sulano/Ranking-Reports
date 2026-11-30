import { describe, it, expect } from 'vitest'
import {
  countriesOf, readGscParams, withView, defaultSite, reportedBpDomains, PAGE_STEP,
  splitByTracked, filterView, sortView, nextSort, countryFilterLabel, DEFAULT_SORT, type ViewRow,
} from './gscView'
import { BRAND_BY_SLUG } from './brands'
import type { GscRow } from '../../api/_lib/gsc.js'

const r = (query: string, country: string, position: number, clicks: number, impressions: number): GscRow =>
  ({ query, country, position, clicks, impressions })

const ROWS = [
  r('Rooster Bet', 'AU', 3, 5, 100),
  r('casino', 'CA', 12, 1, 300),
  r('slots', 'AU', 10, 2, 100),
  r('poker', 'NZ', 40, 0, 10),
]

const rec = (domain: string, keyword: string, country: string, position: string) => ({ domain, keyword, country, position })

describe('splitByTracked', () => {
  const google = [
    r('rooster bet', 'AU', 1.2, 274, 689),
    r('rooster bet', 'CA', 2.5, 7, 300),
    r('rooster casino', 'AU', 2.0, 27, 208),
  ]
  const records = [
    rec('roosters.bet', 'Rooster Bet', 'AU', '1'),
    rec('roosters.bet', 'rooster bet', 'Canada', 'NR'),
    rec('roosters.bet', 'roosterbet casino', 'NZ', '4'),
    rec('roostersbet.com', 'rooster casino', 'AU', '2'),
  ]

  it('puts searches on this site\'s Ahrefs list in that country on top, with the Ahrefs position', () => {
    const { tracked } = splitByTracked(google, records, 'roosters.bet')
    const au = tracked.find((t) => t.country === 'AU' && t.query === 'Rooster Bet')
    expect(au).toEqual({ query: 'Rooster Bet', country: 'AU', ahrefs: 1, position: 1.2, clicks: 274, impressions: 689 })
    expect(tracked.find((t) => t.country === 'CA')?.ahrefs).toBe('NR')
  })

  it('keeps tracked keywords Google has no data for, with no Google figures', () => {
    const { tracked } = splitByTracked(google, records, 'roosters.bet')
    expect(tracked.find((t) => t.query === 'roosterbet casino')).toEqual(
      { query: 'roosterbet casino', country: 'NZ', ahrefs: 4, position: null, clicks: null, impressions: null },
    )
    expect(tracked).toHaveLength(3)
  })

  it('lists every other Google search below, without an Ahrefs position', () => {
    const { others } = splitByTracked(google, records, 'roosters.bet')
    // 'rooster casino' is tracked for another site only, so for this site it is not tracked.
    expect(others).toEqual([{ query: 'rooster casino', country: 'AU', ahrefs: null, position: 2.0, clicks: 27, impressions: 208 }])
  })

  it('leaves out records outside the brand\'s reported markets', () => {
    // RoosterBet does not report DE, so a DE record is not "tracked" on this page.
    const { tracked } = splitByTracked([], [rec('roosters.bet', 'rooster bet', 'DE', '3')], 'roosters.bet')
    expect(tracked).toEqual([])
  })
})

const v = (query: string, country: string, ahrefs: ViewRow['ahrefs'], position: number | null, clicks: number | null, impressions: number | null): ViewRow =>
  ({ query, country, ahrefs, position, clicks, impressions })

describe('filterView', () => {
  const VIEW = ROWS.map((x) => v(x.query, x.country, null, x.position, x.clicks, x.impressions))
  it('empty countries means all', () => {
    expect(filterView(VIEW, { countries: [], search: '', page1: false })).toHaveLength(4)
  })
  it('filters by country', () => {
    expect(filterView(VIEW, { countries: ['AU'], search: '', page1: false }).map((x) => x.query)).toEqual(['Rooster Bet', 'slots'])
  })
  it('search is trimmed, case-insensitive substring', () => {
    expect(filterView(VIEW, { countries: [], search: '  ROOSTER ', page1: false })).toHaveLength(1)
    expect(filterView(VIEW, { countries: [], search: 'o', page1: false })).toHaveLength(4)
  })
  it('page1 means a Google position of 10 or better, so rows without Google data drop out', () => {
    const withMissing = [...VIEW, v('tracked only', 'AU', 3, null, null, null)]
    expect(filterView(withMissing, { countries: [], search: '', page1: true }).map((x) => x.query)).toEqual(['Rooster Bet', 'slots'])
  })
})

describe('sortView', () => {
  const rows = [
    v('b', 'CA', 5, 4.0, 10, 100),
    v('a', 'AU', 'NR', 2.0, 30, 300),
    v('c', 'NZ', null, null, null, null),
    v('d', 'AU', 1, 9.5, 0, 50),
  ]
  const order = (key: Parameters<typeof nextSort>[1], dir: 'asc' | 'desc') => sortView(rows, { key, dir }).map((x) => x.query)

  it('defaults to impressions, highest first', () => {
    expect(DEFAULT_SORT).toEqual({ key: 'impressions', dir: 'desc' })
    expect(order('impressions', 'desc')).toEqual(['a', 'b', 'd', 'c'])
  })

  it('keeps rows without Google data last in either direction', () => {
    expect(order('impressions', 'asc')).toEqual(['d', 'b', 'a', 'c'])
    expect(order('position', 'desc')).toEqual(['d', 'b', 'a', 'c'])
  })

  it('sorts Ahrefs best first with not-on-page-1 after every number', () => {
    expect(order('ahrefs', 'asc')).toEqual(['d', 'b', 'a', 'c'])
    expect(order('ahrefs', 'desc')).toEqual(['a', 'b', 'd', 'c'])
  })

  it('sorts text A to Z and back', () => {
    expect(order('query', 'asc')).toEqual(['a', 'b', 'c', 'd'])
    expect(order('country', 'desc')).toEqual(['c', 'b', 'a', 'd'])
  })

  it('does not change the rows it is given', () => {
    const copy = [...rows]
    sortView(rows, { key: 'clicks', dir: 'desc' })
    expect(rows).toEqual(copy)
  })
})

describe('nextSort', () => {
  it('flips the direction when the same column is clicked again', () => {
    expect(nextSort({ key: 'impressions', dir: 'desc' }, 'impressions')).toEqual({ key: 'impressions', dir: 'asc' })
  })
  it('starts counts highest first and positions and text from the top', () => {
    expect(nextSort(DEFAULT_SORT, 'clicks')).toEqual({ key: 'clicks', dir: 'desc' })
    expect(nextSort(DEFAULT_SORT, 'position')).toEqual({ key: 'position', dir: 'asc' })
    expect(nextSort(DEFAULT_SORT, 'ahrefs')).toEqual({ key: 'ahrefs', dir: 'asc' })
    expect(nextSort(DEFAULT_SORT, 'query')).toEqual({ key: 'query', dir: 'asc' })
  })
})

describe('countryFilterLabel', () => {
  const markets = ['AU', 'CA', 'IT', 'NZ']
  it('names the choice', () => {
    expect(countryFilterLabel([], markets)).toBe('All countries')
    expect(countryFilterLabel(['NZ', 'AU', 'IT', 'CA'], markets)).toBe('Our markets')
    expect(countryFilterLabel(['AU'], markets)).toBe('AU')
    expect(countryFilterLabel(['AU', 'GB', 'US'], markets)).toBe('AU, GB, US')
    expect(countryFilterLabel(['AU', 'GB', 'US', 'IE'], markets)).toBe('4 countries')
  })
})

describe('countriesOf', () => {
  it('distinct, by total impressions desc, ties by code', () => {
    expect(countriesOf(ROWS)).toEqual(['CA', 'AU', 'NZ'])
    expect(countriesOf([r('a', 'DE', 1, 0, 5), r('b', 'AU', 1, 0, 5)])).toEqual(['AU', 'DE'])
  })
})

describe('readGscParams', () => {
  it('defaults', () => {
    expect(readGscParams(new URLSearchParams(''))).toEqual({ view: 'rankings', gsite: null, days: 28 })
  })
  it('reads valid values', () => {
    expect(readGscParams(new URLSearchParams('view=google&gsite=a.com&days=90'))).toEqual({ view: 'google', gsite: 'a.com', days: 90 })
  })
  it('bad values fall back', () => {
    expect(readGscParams(new URLSearchParams('view=x&days=30&gsite='))).toEqual({ view: 'rankings', gsite: null, days: 28 })
  })
})

describe('withView', () => {
  it('only toggles view and returns a new object', () => {
    const s = new URLSearchParams('site=a.com&kw=x&pos=1')
    const g = withView(s, 'google')
    expect(g).not.toBe(s)
    expect(g.get('view')).toBe('google')
    expect(g.get('site')).toBe('a.com')
    expect(g.get('kw')).toBe('x')
    expect(g.get('pos')).toBe('1')
    expect(s.has('view')).toBe(false)
    const back = withView(g, 'rankings')
    expect(back.has('view')).toBe(false)
    expect(back.toString()).toBe('site=a.com&kw=x&pos=1')
  })
})

describe('reportedBpDomains / defaultSite', () => {
  const rb = BRAND_BY_SLUG['roosterbet']
  it('hides retired domains and puts main first', () => {
    const d = reportedBpDomains(rb)
    expect(d[0]).toBe(rb.mainDomain)
    expect(d).not.toContain('casinoroosters.com')
    expect(new Set(d).size).toBe(d.length)
  })
  it('gsite wins when reported', () => {
    const d = reportedBpDomains(rb)
    expect(defaultSite(rb, undefined, 'x.com', d[d.length - 1])).toBe(d[d.length - 1])
  })
  it('a single reported filter or site param is used', () => {
    const d = reportedBpDomains(rb)
    const other = d[1]
    expect(defaultSite(rb, other, null, null)).toBe(other)
    expect(defaultSite(rb, undefined, other, null)).toBe(other)
  })
  it('comma lists, all and retired domains fall back to main', () => {
    const d = reportedBpDomains(rb)
    expect(defaultSite(rb, undefined, `${d[0]},${d[1]}`, null)).toBe(rb.mainDomain)
    expect(defaultSite(rb, undefined, 'all', null)).toBe(rb.mainDomain)
    expect(defaultSite(rb, 'casinoroosters.com', null, 'casinoroosters.com')).toBe(rb.mainDomain)
  })
  it('?site= wins over the path filter when both are present', () => {
    const d = reportedBpDomains(rb)
    expect(defaultSite(rb, d[1], d[2], null)).toBe(d[2])
  })
  it('a ?site= comma list beats a single path filter and gives main', () => {
    const d = reportedBpDomains(rb)
    expect(defaultSite(rb, d[1], `${d[1]},${d[2]}`, null)).toBe(rb.mainDomain)
  })
  it('an unmatched ?site= opens the main domain (Rankings shows BP sites without main; the Google tab needs one site)', () => {
    const d = reportedBpDomains(rb)
    expect(defaultSite(rb, d[1], 'casinoroosters.com', null)).toBe(rb.mainDomain)
  })
  it('gsite wins over both', () => {
    const d = reportedBpDomains(rb)
    expect(defaultSite(rb, d[1], d[2], d[0])).toBe(d[0])
  })
  it('exports PAGE_STEP', () => expect(PAGE_STEP).toBe(200))
})
