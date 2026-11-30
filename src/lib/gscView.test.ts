import { describe, it, expect } from 'vitest'
import {
  countriesOf, readGscParams, withView, defaultSite, reportedBpDomains, PAGE_STEP,
  buildMarketView, filterMatrix, sortMatrix, nextMatrixSort, DEFAULT_MATRIX_SORT, type MatrixRow,
  filterView, sortView, nextSort, countryFilterLabel, DEFAULT_SORT, type ViewRow,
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

describe('buildMarketView', () => {
  const MARKETS = ['AU', 'CA', 'IT', 'NZ']
  const google = [
    r('rooster bet', 'AU', 1.2, 274, 689),
    r('rooster bet', 'CA', 2.5, 7, 300),
    r('rooster bet', 'GB', 8.4, 1, 120),
    r('rooster casino', 'AU', 2.0, 27, 208),
    r('rooster casino', 'IT', 3.0, 2, 50),
    r('roosterbet bonus', 'DE', 14, 0, 60),
  ]
  const records = [
    rec('roosters.bet', 'Rooster Bet', 'AU', '1'),
    rec('roosters.bet', 'rooster bet', 'Canada', 'NR'),
    rec('roosters.bet', 'roosterbet casino', 'NZ', '4'),
    rec('roostersbet.com', 'rooster casino', 'AU', '2'),
    rec('roosters.bet', 'rooster bet', 'DE', '3'),
  ]
  const view = buildMarketView(google, records, 'roosters.bet', MARKETS)
  const empty = { position: null, clicks: null, impressions: null, ahrefs: null }

  it('gives each keyword this site tracks one row, with Google and Ahrefs per market', () => {
    expect(view.tracked.map((t) => t.query)).toEqual(['Rooster Bet', 'roosterbet casino'])
    const row = view.tracked[0]
    expect(row.tracked).toBe(true)
    expect(row.cells.AU).toEqual({ position: 1.2, clicks: 274, impressions: 689, ahrefs: 1 })
    expect(row.cells.CA).toEqual({ position: 2.5, clicks: 7, impressions: 300, ahrefs: 'NR' })
    expect(row.cells.IT).toEqual(empty)
    expect(row.impressions).toBe(989)
  })

  it('keeps a tracked keyword Google has no data for, with no total', () => {
    const row = view.tracked[1]
    expect(row.cells.NZ).toEqual({ position: null, clicks: null, impressions: null, ahrefs: 4 })
    expect(row.impressions).toBeNull()
  })

  it('puts untracked searches in our markets under "also ranking", one row per search', () => {
    // 'rooster casino' is tracked for another site only, so it is not tracked here.
    expect(view.alsoRanking).toHaveLength(1)
    expect(view.alsoRanking[0].query).toBe('rooster casino')
    expect(view.alsoRanking[0].tracked).toBe(false)
    expect(view.alsoRanking[0].cells.IT).toEqual({ position: 3.0, clicks: 2, impressions: 50, ahrefs: null })
    expect(view.alsoRanking[0].impressions).toBe(258)
  })

  it('lists searches outside our markets separately, tracked keywords included', () => {
    // DE is not a RoosterBet market, so the DE record is not tracked and its Google row goes here.
    expect(view.otherCountries.map((o) => `${o.query}|${o.country}`).sort()).toEqual(['rooster bet|GB', 'roosterbet bonus|DE'])
    expect(view.otherCountries.every((o) => o.ahrefs === null)).toBe(true)
  })

  it('has every market in every row', () => {
    for (const row of [...view.tracked, ...view.alsoRanking]) expect(Object.keys(row.cells).sort()).toEqual(MARKETS)
  })
})

const m = (query: string, impressions: number | null, positions: Record<string, number>): MatrixRow => ({
  query,
  tracked: false,
  impressions,
  cells: Object.fromEntries(['AU', 'IT'].map((c) => [c, {
    position: positions[c] ?? null, clicks: null, impressions: positions[c] === undefined ? null : 1, ahrefs: null,
  }])),
})

describe('sortMatrix', () => {
  const rows = [m('c', null, {}), m('b', 258, { AU: 2.0, IT: 3.0 }), m('a', 989, { AU: 1.2 })]
  const order = (key: string, dir: 'asc' | 'desc') => sortMatrix(rows, { key, dir }).map((x) => x.query)

  it('defaults to total impressions, highest first, keywords with none last', () => {
    expect(DEFAULT_MATRIX_SORT).toEqual({ key: 'impressions', dir: 'desc' })
    expect(order('impressions', 'desc')).toEqual(['a', 'b', 'c'])
    expect(order('impressions', 'asc')).toEqual(['b', 'a', 'c'])
  })

  it('sorts by one country\'s position, best first, empty cells last', () => {
    expect(order('AU', 'asc')).toEqual(['a', 'b', 'c'])
    expect(order('AU', 'desc')).toEqual(['b', 'a', 'c'])
    expect(order('IT', 'asc')).toEqual(['b', 'a', 'c'])
  })

  it('sorts keywords A to Z and does not change its input', () => {
    const copy = [...rows]
    expect(order('query', 'asc')).toEqual(['a', 'b', 'c'])
    expect(rows).toEqual(copy)
  })
})

describe('nextMatrixSort', () => {
  it('flips on the same column; totals start highest first, countries and keywords from the top', () => {
    expect(nextMatrixSort(DEFAULT_MATRIX_SORT, 'impressions')).toEqual({ key: 'impressions', dir: 'asc' })
    expect(nextMatrixSort(DEFAULT_MATRIX_SORT, 'AU')).toEqual({ key: 'AU', dir: 'asc' })
    expect(nextMatrixSort(DEFAULT_MATRIX_SORT, 'query')).toEqual({ key: 'query', dir: 'asc' })
    expect(nextMatrixSort({ key: 'query', dir: 'asc' }, 'impressions')).toEqual({ key: 'impressions', dir: 'desc' })
  })
})

describe('filterMatrix', () => {
  const rows = [m('rooster bet', 989, { AU: 1.2 }), m('roosterbet casino', null, {}), m('rooster casino', 258, { AU: 12, IT: 3.0 })]
  it('searches keywords, trimmed and case-insensitive', () => {
    expect(filterMatrix(rows, { search: ' CASINO ', page1: false }).map((x) => x.query)).toEqual(['roosterbet casino', 'rooster casino'])
  })
  it('page 1 only keeps keywords on page 1 in at least one market', () => {
    expect(filterMatrix(rows, { search: '', page1: true }).map((x) => x.query)).toEqual(['rooster bet', 'rooster casino'])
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
