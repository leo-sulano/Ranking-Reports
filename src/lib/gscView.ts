import { brandCountries, isReported, normalizeCountry, type Brand } from './brands'
import { normalizeKeyword, type DiscoveryRow } from '../../api/_lib/keywordDiscovery.js'
import { parsePosition } from './parser'

export type GscFilters = { countries: string[]; search: string; page1: boolean }
export type GscView = 'rankings' | 'google'
export type GscDays = 7 | 28 | 90

/** How many rows the table adds each time "Show more" is pressed. */
export const PAGE_STEP = 200

/**
 * One search and its figures. From Google: average position, clicks and impressions. From Ahrefs
 * (sites Search Console doesn't have): Site Explorer's position, no clicks, and the monthly
 * search volume in `impressions`. A GscRow is one of these.
 */
export type SearchRow = { query: string; country: string; position: number; clicks: number | null; impressions: number | null }

/** One row of the "Other countries" list: a search outside the brand's markets. */
export type ViewRow = SearchRow

/** A site's Site Explorer keywords as search rows: search volume where Google has impressions, no clicks. */
export function discoverySearchRows(rows: readonly DiscoveryRow[], site: string): SearchRow[] {
  const s = site.toLowerCase()
  return rows
    .filter((r) => r.domain.toLowerCase() === s)
    .map((r) => ({ query: r.keyword, country: r.country, position: r.position, clicks: null, impressions: r.volume }))
}

/** a + b where either may be unknown; unknown only when both are. */
const addKnown = (a: number | null, b: number | null): number | null => (a === null && b === null ? null : (a ?? 0) + (b ?? 0))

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
  rows: readonly SearchRow[],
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
      otherCountries.push({ query: g.query, country: g.country, position: g.position, clicks: g.clicks, impressions: g.impressions })
      continue
    }
    const row = rowFor(g.query, false)
    const cell = row.cells[g.country]
    // Google keeps "x  y" and "x y" apart; they share a row here, so their figures are added
    // and the position is averaged by impressions, like Google averages it. With no
    // impressions (Ahrefs rows without a volume) the better position stands.
    if (cell.position === null) {
      cell.position = g.position
    } else {
      const before = cell.impressions ?? 0
      const weight = before + (g.impressions ?? 0)
      cell.position = weight > 0
        ? Math.round(((cell.position * before + g.position * (g.impressions ?? 0)) / weight) * 10) / 10
        : Math.min(cell.position, g.position)
    }
    cell.clicks = addKnown(cell.clicks, g.clicks)
    cell.impressions = addKnown(cell.impressions, g.impressions)
    row.impressions = addKnown(row.impressions, g.impressions)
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
      (!f.page1 || r.position <= 10),
  )
}

export type SortKey = 'query' | 'country' | 'position' | 'clicks' | 'impressions'
export type Sort = { key: SortKey; dir: 'asc' | 'desc' }
export const DEFAULT_SORT: Sort = { key: 'impressions', dir: 'desc' }

/**
 * A sorted copy. Unknown figures (Ahrefs has no clicks, and not every keyword has a volume) go
 * last in either direction; ties fall back to impressions (highest first), then search and country.
 */
export function sortView(rows: ViewRow[], sort: Sort): ViewRow[] {
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = a[sort.key]
    const y = b[sort.key]
    if (x === null || y === null) {
      if (x !== y) return x === null ? 1 : -1
    } else {
      const c = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
      if (c !== 0) return sign * c
    }
    return (b.impressions ?? -1) - (a.impressions ?? -1) || a.query.localeCompare(b.query) || a.country.localeCompare(b.country)
  })
}

/** Clicking a header: the same column flips; a new one starts with counts highest first, positions and text from the top. */
export function nextSort(current: Sort, key: SortKey): Sort {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
  return { key, dir: key === 'clicks' || key === 'impressions' ? 'desc' : 'asc' }
}

/** What the Countries button says. */
export function countryFilterLabel(selected: string[]): string {
  if (selected.length === 0) return 'All countries'
  return selected.length <= 3 ? selected.join(', ') : `${selected.length} countries`
}

/** Distinct countries, most impressions (or search volume) first; an unknown volume counts as none. */
export function countriesOf(rows: readonly SearchRow[]): string[] {
  const total = new Map<string, number>()
  for (const r of rows) total.set(r.country, (total.get(r.country) ?? 0) + (r.impressions ?? 0))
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
