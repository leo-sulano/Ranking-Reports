import { describe, it, expect } from 'vitest'
import {
  countriesOf, readGscParams, withView, defaultSite, reportedBpDomains, PAGE_STEP,
  buildMarketView, filterMatrix, sortMatrix, nextMatrixSort, DEFAULT_MATRIX_SORT, type MatrixRow,
  filterView, sortView, nextSort, countryFilterLabel, DEFAULT_SORT, type ViewRow,
  discoverySearchRows,
} from './gscView'
import { BRAND_BY_SLUG } from './brands'
import type { GscRow } from '../../api/_lib/gsc.js'
import type { DiscoveryRow } from '../../api/_lib/keywordDiscovery.js'

// ── Ahrefs for sites Search Console doesn't have (the brands' official sites) ──

const dr = (domain: string, keyword: string, country: string, position: number, volume: number | null): DiscoveryRow => ({
  cycle: '2026-11-16', brand: 'RoosterBet', domain, country, keyword, position, positionKind: 'organic', url: `https://${domain}/`, volume, ahrefsChecked: null,
})

describe('discoverySearchRows', () => {
  it("keeps the chosen site's Site Explorer keywords, with search volume where Google has impressions and no clicks", () => {
    const rows = discoverySearchRows([
      dr('rooster.bet', 'roosterbet', 'AU', 1, 2400),
      dr('roosters.bet', 'roosterbet', 'AU', 3, 2400),
      dr('Rooster.Bet', 'rooster casino', 'GB', 12, null),
    ], 'rooster.bet')
    expect(rows).toEqual([
      { query: 'roosterbet', country: 'AU', position: 1, clicks: null, impressions: 2400 },
      { query: 'rooster casino', country: 'GB', position: 12, clicks: null, impressions: null },
    ])
  })
})

describe('buildMarketView from Ahrefs rows', () => {
  const MARKETS = ['AU', 'CA', 'IT', 'NZ']
  const records = [
    { domain: 'rooster.bet', keyword: 'roosterbet', country: 'AU', position: '1' },
    { domain: 'rooster.bet', keyword: 'roosterbet', country: 'CA', position: 'NR' },
  ]

  it('fills the matrix with Site Explorer positions and volumes, and keeps the Rank Tracker line', () => {
    const view = buildMarketView(
      discoverySearchRows([dr('rooster.bet', 'roosterbet', 'AU', 1, 2400), dr('rooster.bet', 'rooster casino', 'AU', 2, null)], 'rooster.bet'),
      records, 'rooster.bet', MARKETS,
    )
    expect(view.tracked[0].cells.AU).toEqual({ position: 1, clicks: null, impressions: 2400, ahrefs: 1 })
    expect(view.tracked[0].cells.CA).toEqual({ position: null, clicks: null, impressions: null, ahrefs: 'NR' })
    expect(view.tracked[0].impressions).toBe(2400)
    // An unknown volume stays unknown -- it is not a zero.
    expect(view.alsoRanking[0].cells.AU).toEqual({ position: 2, clicks: null, impressions: null, ahrefs: null })
    expect(view.alsoRanking[0].impressions).toBeNull()
  })

  it('keeps the better position when two rows meet in a cell and neither has a volume', () => {
    const rows = [
      { query: 'rooster  casino', country: 'AU', position: 7, clicks: null, impressions: null },
      { query: 'rooster casino', country: 'AU', position: 4, clicks: null, impressions: null },
    ]
    const view = buildMarketView(rows, [], 'rooster.bet', MARKETS)
    expect(view.alsoRanking[0].cells.AU).toEqual({ position: 4, clicks: null, impressions: null, ahrefs: null })
  })

  it('lists other countries with no clicks and the volume as given', () => {
    const view = buildMarketView(
      discoverySearchRows([dr('rooster.bet', 'rooster casino', 'GB', 12, null)], 'rooster.bet'), [], 'rooster.bet', MARKETS,
    )
    expect(view.otherCountries).toEqual([{ query: 'rooster casino', country: 'GB', position: 12, clicks: null, impressions: null }])
  })
})

describe('sortView with unknown figures', () => {
  it('puts rows with no clicks or volume last in either direction', () => {
    const rows: ViewRow[] = [
      { query: 'a', country: 'GB', position: 3, clicks: null, impressions: null },
      { query: 'b', country: 'GB', position: 5, clicks: null, impressions: 90 },
      { query: 'c', country: 'GB', position: 1, clicks: null, impressions: 400 },
    ]
    expect(sortView(rows, { key: 'impressions', dir: 'desc' }).map((r) => r.query)).toEqual(['c', 'b', 'a'])
    expect(sortView(rows, { key: 'impressions', dir: 'asc' }).map((r) => r.query)).toEqual(['b', 'c', 'a'])
    expect(sortView(rows, { key: 'position', dir: 'asc' }).map((r) => r.query)).toEqual(['c', 'a', 'b'])
  })
})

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
    expect(view.otherCountries.find((o) => o.country === 'GB')).toEqual({ query: 'rooster bet', country: 'GB', position: 8.4, clicks: 1, impressions: 120 })
  })

  it('merges Google searches that differ only in spacing into one cell, weighting the position by impressions', () => {
    const merged = buildMarketView([r('rooster  bet', 'AU', 2, 10, 100), r('rooster bet', 'AU', 4, 20, 300)], [], 'roosters.bet', MARKETS)
    expect(merged.alsoRanking).toHaveLength(1)
    expect(merged.alsoRanking[0].cells.AU).toEqual({ position: 3.5, clicks: 30, impressions: 400, ahrefs: null })
    expect(merged.alsoRanking[0].impressions).toBe(400)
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

const v = (query: string, country: string, position: number, clicks: number, impressions: number): ViewRow =>
  ({ query, country, position, clicks, impressions })

describe('filterView', () => {
  const VIEW = ROWS.map((x) => v(x.query, x.country, x.position, x.clicks, x.impressions))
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
  it('page1 means a Google position of 10 or better', () => {
    expect(filterView(VIEW, { countries: [], search: '', page1: true }).map((x) => x.query)).toEqual(['Rooster Bet', 'slots'])
  })
})

describe('sortView', () => {
  const rows = [
    v('b', 'CA', 4.0, 10, 100),
    v('a', 'AU', 2.0, 30, 300),
    v('c', 'NZ', 40, 0, 100),
    v('d', 'AU', 9.5, 0, 50),
  ]
  const order = (key: Parameters<typeof nextSort>[1], dir: 'asc' | 'desc') => sortView(rows, { key, dir }).map((x) => x.query)

  it('defaults to impressions, highest first, ties by search', () => {
    expect(DEFAULT_SORT).toEqual({ key: 'impressions', dir: 'desc' })
    expect(order('impressions', 'desc')).toEqual(['a', 'b', 'c', 'd'])
    expect(order('impressions', 'asc')).toEqual(['d', 'b', 'c', 'a'])
  })

  it('sorts positions best first and back', () => {
    expect(order('position', 'asc')).toEqual(['a', 'b', 'd', 'c'])
    expect(order('position', 'desc')).toEqual(['c', 'd', 'b', 'a'])
  })

  it('sorts text A to Z and back, ties by impressions', () => {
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
    expect(nextSort(DEFAULT_SORT, 'query')).toEqual({ key: 'query', dir: 'asc' })
  })
})

describe('countryFilterLabel', () => {
  it('names the choice', () => {
    expect(countryFilterLabel([])).toBe('All countries')
    expect(countryFilterLabel(['GB'])).toBe('GB')
    expect(countryFilterLabel(['GB', 'US', 'IE'])).toBe('GB, US, IE')
    expect(countryFilterLabel(['GB', 'US', 'IE', 'DE'])).toBe('4 countries')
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
