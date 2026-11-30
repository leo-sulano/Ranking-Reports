import { brandCountries, isReported, normalizeCountry, type Brand } from './brands'
import type { GscRow } from '../../api/_lib/gsc.js'
import { gscKey } from './gscCompare'
import { parsePosition } from './parser'

export type GscFilters = { countries: string[]; search: string; page1: boolean }
export type GscView = 'rankings' | 'google'
export type GscDays = 7 | 28 | 90

/** How many rows the table adds each time "Show more" is pressed. */
export const PAGE_STEP = 200

/** One row of either table: a Google search, or a tracked keyword Google has no data for (Google figures null). */
export type ViewRow = {
  query: string
  country: string
  /** This site's latest Ahrefs position; null when the search is not tracked or has no position. */
  ahrefs: number | 'NR' | null
  position: number | null
  clicks: number | null
  impressions: number | null
}

/**
 * Splits Google's searches for `site` into the ones on that site's Ahrefs list in that country
 * (with the Ahrefs position) and the rest. Tracked keywords Google has no data for stay in the
 * first list with empty Google figures. Records outside the brand's reported markets don't count.
 */
export function splitByTracked(
  rows: GscRow[],
  records: ReadonlyArray<{ domain: string; keyword: string; country: string; position: string }>,
  site: string,
): { tracked: ViewRow[]; others: ViewRow[] } {
  const google = new Map<string, GscRow>()
  for (const row of rows) google.set(gscKey(row.query, row.country), row)

  const tracked: ViewRow[] = []
  const seen = new Set<string>()
  for (const rec of records) {
    if (rec.domain.toLowerCase() !== site.toLowerCase() || !isReported(rec.domain, rec.country)) continue
    const country = normalizeCountry(rec.country)
    const key = gscKey(rec.keyword, country)
    if (!country || seen.has(key)) continue
    seen.add(key)
    const g = google.get(key)
    tracked.push({
      query: rec.keyword,
      country,
      ahrefs: parsePosition(rec.position),
      position: g?.position ?? null,
      clicks: g?.clicks ?? null,
      impressions: g?.impressions ?? null,
    })
  }

  const others: ViewRow[] = []
  for (const row of rows) {
    if (seen.has(gscKey(row.query, row.country))) continue
    others.push({ query: row.query, country: row.country, ahrefs: null, position: row.position, clicks: row.clicks, impressions: row.impressions })
  }
  return { tracked, others }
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
