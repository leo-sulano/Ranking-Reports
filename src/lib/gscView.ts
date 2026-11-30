import { brandCountries, isReported, normalizeCountry, type Brand } from './brands'
import type { GscRow } from '../../api/_lib/gsc.js'
import { normalizeKeyword } from '../../api/_lib/keywordDiscovery.js'
import { parsePosition } from './parser'

export type GscFilters = { countries: string[]; search: string; page1: boolean }
export type GscView = 'rankings' | 'google'
export type GscDays = 7 | 28 | 90

/** How many rows the table adds each time "Show more" is pressed. */
export const PAGE_STEP = 200

/** One row of the "Other countries" list: a Google search outside the brand's markets. */
export type ViewRow = {
  query: string
  country: string
  /** Kept for the shared sort; always null in the other-countries list (nothing is tracked there). */
  ahrefs: number | 'NR' | null
  position: number | null
  clicks: number | null
  impressions: number | null
}

/** One market's cell in the matrix: Google's figures (null when Google has none) and this site's Ahrefs position. */
export type MatrixCell = { position: number | null; clicks: number | null; impressions: number | null; ahrefs: number | 'NR' | null }

/** One keyword across the brand's markets. `impressions` is the total over the markets, null when Google has none. */
export type MatrixRow = { query: string; tracked: boolean; cells: Record<string, MatrixCell>; impressions: number | null }

/**
 * The Google tab's data, shaped like the Rankings tab: one matrix row per keyword across the
 * brand's markets — the keywords on this site's Ahrefs list first (with the Ahrefs position per
 * market, kept even when Google has no data), then the other searches in those markets — and a
 * plain list of the searches in every other country. Keywords match after normalization; only
 * this site's records in the brand's reported markets count as tracked.
 */
export function buildMarketView(
  rows: GscRow[],
  records: ReadonlyArray<{ domain: string; keyword: string; country: string; position: string }>,
  site: string,
  markets: string[],
): { tracked: MatrixRow[]; alsoRanking: MatrixRow[]; otherCountries: ViewRow[] } {
  const inMarket = new Set(markets)
  const byKeyword = new Map<string, MatrixRow>()
  const rowFor = (keyword: string, tracked: boolean): MatrixRow => {
    const key = normalizeKeyword(keyword)
    let row = byKeyword.get(key)
    if (!row) {
      const cells: Record<string, MatrixCell> = {}
      for (const c of markets) cells[c] = { position: null, clicks: null, impressions: null, ahrefs: null }
      row = { query: keyword, tracked, cells, impressions: null }
      byKeyword.set(key, row)
    }
    return row
  }

  // Tracked keywords first, so a row keeps the Ahrefs wording of the keyword.
  for (const rec of records) {
    if (rec.domain.toLowerCase() !== site.toLowerCase() || !isReported(rec.domain, rec.country)) continue
    const country = normalizeCountry(rec.country)
    if (!inMarket.has(country)) continue
    const cell = rowFor(rec.keyword, true).cells[country]
    if (cell.ahrefs === null) cell.ahrefs = parsePosition(rec.position)
  }

  const otherCountries: ViewRow[] = []
  for (const g of rows) {
    if (!inMarket.has(g.country)) {
      otherCountries.push({ query: g.query, country: g.country, ahrefs: null, position: g.position, clicks: g.clicks, impressions: g.impressions })
      continue
    }
    const row = rowFor(g.query, false)
    Object.assign(row.cells[g.country], { position: g.position, clicks: g.clicks, impressions: g.impressions })
    row.impressions = (row.impressions ?? 0) + g.impressions
  }

  const all = [...byKeyword.values()]
  return { tracked: all.filter((r) => r.tracked), alsoRanking: all.filter((r) => !r.tracked), otherCountries }
}

/** The matrix's sort: 'query', 'impressions' (total over the markets) or a market code (that market's Google position). */
export type MatrixSort = { key: string; dir: 'asc' | 'desc' }
export const DEFAULT_MATRIX_SORT: MatrixSort = { key: 'impressions', dir: 'desc' }

function matrixValue(row: MatrixRow, key: string): string | number | null {
  if (key === 'query') return row.query
  if (key === 'impressions') return row.impressions
  return row.cells[key]?.position ?? null
}

/** A sorted copy; empty values last in either direction, ties by total impressions then keyword. */
export function sortMatrix(rows: MatrixRow[], sort: MatrixSort): MatrixRow[] {
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = matrixValue(a, sort.key)
    const y = matrixValue(b, sort.key)
    if (x === null || y === null) {
      if (x !== y) return x === null ? 1 : -1
    } else {
      const c = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
      if (c !== 0) return sign * c
    }
    return (b.impressions ?? -1) - (a.impressions ?? -1) || a.query.localeCompare(b.query)
  })
}

/** The same column flips; total impressions starts highest first, countries and keywords from the top. */
export function nextMatrixSort(current: MatrixSort, key: string): MatrixSort {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
  return { key, dir: key === 'impressions' ? 'desc' : 'asc' }
}

/** Search on the keyword; "Page 1 only" keeps keywords on page 1 (Google) in at least one market. */
export function filterMatrix(rows: MatrixRow[], f: { search: string; page1: boolean }): MatrixRow[] {
  const q = f.search.trim().toLowerCase()
  return rows.filter(
    (r) =>
      (!q || r.query.toLowerCase().includes(q)) &&
      (!f.page1 || Object.values(r.cells).some((c) => c.position !== null && c.position <= 10)),
  )
}

export function filterView(rows: ViewRow[], f: GscFilters): ViewRow[] {
  const q = f.search.trim().toLowerCase()
  return rows.filter(
    (r) =>
      (f.countries.length === 0 || f.countries.includes(r.country)) &&
      (!q || r.query.toLowerCase().includes(q)) &&
      (!f.page1 || (r.position !== null && r.position <= 10)),
  )
}

export type SortKey = 'query' | 'country' | 'ahrefs' | 'position' | 'clicks' | 'impressions'
export type Sort = { key: SortKey; dir: 'asc' | 'desc' }
export const DEFAULT_SORT: Sort = { key: 'impressions', dir: 'desc' }

/** "Not on page 1" sorts after every real position. */
const NR_RANK = 1_000

function sortValue(row: ViewRow, key: SortKey): string | number | null {
  if (key === 'query' || key === 'country') return row[key]
  if (key === 'ahrefs') return row.ahrefs === 'NR' ? NR_RANK : row.ahrefs
  return row[key]
}

/**
 * A sorted copy. Rows with no value for the column (no Google data, not tracked) go last in
 * either direction; ties fall back to impressions (highest first), then search and country.
 */
export function sortView(rows: ViewRow[], sort: Sort): ViewRow[] {
  const sign = sort.dir === 'asc' ? 1 : -1
  const byImpressions = (a: ViewRow, b: ViewRow) => (b.impressions ?? -1) - (a.impressions ?? -1)
  return [...rows].sort((a, b) => {
    const x = sortValue(a, sort.key)
    const y = sortValue(b, sort.key)
    if (x === null || y === null) {
      if (x !== y) return x === null ? 1 : -1
    } else {
      const c = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
      if (c !== 0) return sign * c
    }
    return byImpressions(a, b) || a.query.localeCompare(b.query) || a.country.localeCompare(b.country)
  })
}

/** Clicking a header: the same column flips; a new one starts with counts highest first, positions and text from the top. */
export function nextSort(current: Sort, key: SortKey): Sort {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
  return { key, dir: key === 'clicks' || key === 'impressions' ? 'desc' : 'asc' }
}

/** What the Countries button says. */
export function countryFilterLabel(selected: string[], markets: string[]): string {
  if (selected.length === 0) return 'All countries'
  if (markets.length > 0 && selected.length === markets.length && markets.every((m) => selected.includes(m))) {
    return 'Our markets'
  }
  return selected.length <= 3 ? selected.join(', ') : `${selected.length} countries`
}

export function countriesOf(rows: GscRow[]): string[] {
  const total = new Map<string, number>()
  for (const r of rows) total.set(r.country, (total.get(r.country) ?? 0) + r.impressions)
  return [...total.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([c]) => c)
}

export function readGscParams(search: URLSearchParams): { view: GscView; gsite: string | null; days: GscDays } {
  const view = search.get('view') === 'google' ? 'google' : 'rankings'
  const gsite = search.get('gsite')?.trim() || null
  const d = Number(search.get('days'))
  const days: GscDays = d === 7 || d === 28 || d === 90 ? d : 28
  return { view, gsite, days }
}

/** A new URLSearchParams with `view` added or removed and nothing else changed. */
export function withView(search: URLSearchParams, view: GscView): URLSearchParams {
  const next = new URLSearchParams(search)
  if (view === 'google') next.set('view', 'google')
  else next.delete('view')
  return next
}

/** The brand's BP sites that are reported in at least one of its markets; main domain first. */
export function reportedBpDomains(brand: Brand): string[] {
  const countries = brandCountries(brand)
  const kept = brand.domains.filter((d) => countries.some((c) => isReported(d, c)))
  const main = brand.mainDomain
  return kept.includes(main) ? [main, ...kept.filter((d) => d !== main)] : kept
}

/**
 * Which site the Google tab opens on: ?gsite= if reported, else the one site the
 * Rankings tab is showing, else the main domain. Like BPSites, it picks ONE source
 * first (?site= over the path filter) and does not fall back to the other when that
 * source matches nothing. When no single site is chosen (no filter, an unmatched
 * ?site=, several sites) the Google tab uses the main domain, whereas the Rankings
 * tab would show the BP sites without the main one; the tab needs exactly one site.
 */
export function defaultSite(
  brand: Brand,
  domainFilter: string | undefined,
  siteParam: string | null,
  gsite: string | null,
): string {
  const reported = reportedBpDomains(brand)
  const g = gsite?.trim().toLowerCase()
  if (g && reported.includes(g)) return g
  const src = siteParam ?? domainFilter
  if (src) {
    const matched = reported.filter((d) => src.split(',').map((x) => x.trim().toLowerCase()).includes(d))
    if (matched.length === 1) return matched[0]
  }
  return brand.mainDomain
}
