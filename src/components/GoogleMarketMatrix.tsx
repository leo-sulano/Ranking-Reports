import type { CSSProperties, ReactNode } from 'react'
import type { MatrixCell, MatrixRow, MatrixSort } from '../lib/gscView'
import { compactCount } from '../lib/gscCompare'
import { DATE_BAND_BG, DATE_BAND_FG, HEADER_FG, STICKY_KW_BG, TABLE_BORDER } from '../lib/matrixStyle'
import { countryName } from './CountryFilter'

const TOTALS_HEADER_BG = 'var(--mx-totals-header-bg)'
const TOTALS_CELL_BG = 'var(--mx-totals-cell-bg)'

/** Where the figures come from: Search Console, or Ahrefs for a site Search Console doesn't have. */
export type MatrixSource = 'google' | 'ahrefs'

/**
 * The Google tab's "Our markets" matrix, drawn like the Rankings tab's matrix (SnapshotMatrix in
 * BPSites.tsx): a blue date band, the site's coloured header over a column per market, a pinned
 * keyword column, tracked keywords in bold, then an "Also ranking" band. Each cell is Google's
 * average position with its impressions and, for tracked keywords, this site's Ahrefs position
 * underneath ("A 1", "A NR"). Clicking a header sorts both sections.
 *
 * With `source="ahrefs"` (a site Search Console doesn't have, such as a brand's official site)
 * the same matrix shows Site Explorer's position with the monthly search volume in brackets, the
 * "A" line is the Rank Tracker's weekly position, and the band says "Source: Ahrefs".
 */
export function GoogleMarketMatrix({
  source = 'google',
  ahrefsAsOf = null,
  site,
  isMain,
  headerBg,
  cellBg,
  periodLabel,
  days,
  markets,
  tracked,
  alsoRanking,
  alsoTotal,
  sort,
  onSort,
  weekLabel,
  nrText,
  trackedNote,
}: {
  source?: MatrixSource
  /** When Site Explorer's monthly pull finished, e.g. "Nov 26, 2026" (Ahrefs source only). */
  ahrefsAsOf?: string | null
  site: string
  isMain: boolean
  /** The site's colours, the same as in the Rankings matrix (siteColors). */
  headerBg: string
  cellBg: string
  /** Google's date range, e.g. "Nov 1, 2026 – Nov 28, 2026"; null when Google has no data. */
  periodLabel: string | null
  days: number
  markets: string[]
  tracked: MatrixRow[]
  /** The also-ranking rows to show (already paged). */
  alsoRanking: MatrixRow[]
  /** How many also-ranking rows match the filters, before paging. */
  alsoTotal: number
  sort: MatrixSort
  onSort: (key: string) => void
  /** The Ahrefs week, e.g. "Nov 24, 2026"; null when no week is loaded. */
  weekLabel: string | null
  /** What Ahrefs' NR means, e.g. "Not on page 1". */
  nrText: string
  /** Shown instead of the tracked rows when there are none to show (loading, nothing tracked). */
  trackedNote: string | null
}) {
  const border = `1px solid ${TABLE_BORDER}`
  const span = markets.length + 2
  const last = markets.length - 1

  const sortButton = (key: string, label: ReactNode) => {
    const active = sort.key === key
    return (
      <button type="button" onClick={() => onSort(key)} className="inline-flex items-center gap-1 uppercase tracking-[0.1em] font-bold">
        {label}
        <span aria-hidden="true" className={`text-[9px] ${active ? '' : 'opacity-0'}`}>{active && sort.dir === 'asc' ? '▲' : '▼'}</span>
      </button>
    )
  }
  const ariaSort = (key: string) => (sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none')

  const cellStyle = (ci: number): CSSProperties => ({
    background: cellBg,
    borderLeft: isMain && ci === 0 ? undefined : border,
    borderRight: ci === last ? border : undefined,
    borderBottom: border,
  })

  const ahrefs = source === 'ahrefs'
  // Google's positions are averages (1.2); Site Explorer's are single positions (3).
  const pos = (p: number) => (ahrefs ? String(Math.round(p)) : p.toFixed(1))

  const cellTip = (c: MatrixCell, country: string) => {
    const where = countryName(country)
    const main = ahrefs
      ? (c.position === null
        ? `${where}: Ahrefs' Site Explorer has no position for this search.`
        : `${where}: Ahrefs position ${pos(c.position)} in Site Explorer${c.impressions === null ? '' : `, ${c.impressions.toLocaleString()} monthly searches`}.`)
      : (c.position === null
        ? `${where}: Google has no data for this search.`
        : `${where}: Google's average position ${c.position.toFixed(1)}, ${(c.clicks ?? 0).toLocaleString()} clicks, ${(c.impressions ?? 0).toLocaleString()} impressions.`)
    if (c.ahrefs === null) return main
    const tracker = c.ahrefs === 'NR' ? nrText.toLowerCase() : String(c.ahrefs)
    return `${main} Ahrefs${ahrefs ? ' Rank Tracker' : ''}${weekLabel ? ` (week of ${weekLabel})` : ''}: ${tracker}.`
  }

  const row = (r: MatrixRow) => (
    <tr key={r.query}>
      <td
        className={`sticky left-0 z-[5] px-3 py-2 whitespace-nowrap ${r.tracked ? 'font-semibold' : ''}`}
        style={{ background: STICKY_KW_BG, color: 'var(--mx-ink)', borderRight: border, borderBottom: border }}
      >
        {r.query}
      </td>
      {markets.map((c, ci) => {
        const cell = r.cells[c]
        return (
          <td key={c} title={cellTip(cell, c)} className="px-2 py-1.5 text-center align-middle whitespace-nowrap min-w-[90px]" style={cellStyle(ci)}>
            {cell.position === null
              ? <span className="text-[var(--mx-dash)] text-[11px]">–</span>
              : (
                <span className="text-[11px]">
                  {pos(cell.position)}
                  {/* No brackets when the figure is unknown (an Ahrefs keyword without a volume). */}
                  {cell.impressions !== null && (
                    <>{' '}<span className="text-[10px]" style={{ color: 'var(--mx-muted)' }}>({compactCount(cell.impressions)})</span></>
                  )}
                </span>
              )}
            {cell.ahrefs !== null && <div className="text-[10px] leading-tight" style={{ color: 'var(--mx-muted)' }}>A {cell.ahrefs}</div>}
          </td>
        )
      })}
      <td className="px-3 py-1.5 text-center align-middle font-semibold" style={{ background: TOTALS_CELL_BG, borderBottom: border }}>
        {r.impressions === null ? <span className="text-[var(--mx-dash)]">–</span> : r.impressions.toLocaleString()}
      </td>
    </tr>
  )

  const band = (text: string) => (
    <tr>
      <td
        colSpan={span}
        className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]"
        style={{ background: 'var(--mx-bg)', color: 'var(--mx-dash)', borderBottom: border }}
      >
        <span className="sticky left-3">{text}</span>
      </td>
    </tr>
  )
  const note = (text: string) => (
    <tr>
      <td colSpan={span} className="px-3 py-3 text-[12px]" style={{ color: 'var(--mx-muted)', borderBottom: border }}>
        <span className="sticky left-3">{text}</span>
      </td>
    </tr>
  )

  return (
    // shrink-0: inside the tab's scrolling flex column an overflow box could otherwise be squeezed.
    <div className="bg-[var(--mx-bg)] rounded-[6px] text-[var(--mx-ink)] shrink-0 w-full" style={{ border, overflow: 'clip' }}>
      {/* Date band, as on the Rankings tab */}
      <div className="px-4 py-2 text-[13px] font-bold flex flex-wrap items-center gap-2" style={{ background: DATE_BAND_BG, color: DATE_BAND_FG }}>
        <span>{ahrefs ? `Site Explorer${ahrefsAsOf ? ` · ${ahrefsAsOf}` : ''}` : (periodLabel ?? 'Google Search Console')}</span>
        <span
          className="text-[9px] font-bold uppercase tracking-[0.1em] px-1.5 py-[2px] rounded-[3px]"
          style={{ background: TOTALS_HEADER_BG, color: 'white' }}
        >
          {ahrefs ? 'Source: Ahrefs' : `Google · last ${days} days`}
        </span>
        {weekLabel && (
          <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-[3px] whitespace-nowrap" style={{ background: 'rgba(255,255,255,0.22)' }}>
            A = {ahrefs ? 'Rank Tracker' : 'Ahrefs'}, week of {weekLabel}
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="border-collapse text-[11px] w-max min-w-full">
          <thead>
            <tr>
              <th
                rowSpan={2}
                aria-sort={ariaSort('query')}
                className="sticky left-0 z-10 text-left px-3 py-2 text-[11px] whitespace-nowrap w-px"
                style={{ background: STICKY_KW_BG, color: 'var(--mx-ink)', borderRight: border, borderBottom: border }}
              >
                {sortButton('query', 'Keyword')}
              </th>
              <th
                colSpan={markets.length}
                className="px-3 py-2 text-center text-[11px] font-bold whitespace-nowrap"
                style={{ background: headerBg, color: HEADER_FG, borderRight: border, borderBottom: border }}
              >
                {isMain ? 'MAIN' : 'BP'} — {site}
              </th>
              <th
                rowSpan={2}
                aria-sort={ariaSort('impressions')}
                title={ahrefs ? 'Total monthly search volume over our markets' : 'Total impressions over our markets'}
                className="px-3 py-2 text-center text-[11px] whitespace-nowrap"
                style={{ background: TOTALS_HEADER_BG, color: 'white', borderBottom: border }}
              >
                {sortButton('impressions', ahrefs ? 'Search volume' : 'Impressions')}
              </th>
            </tr>
            <tr>
              {markets.map((c, ci) => (
                <th
                  key={c}
                  aria-sort={ariaSort(c)}
                  title={ahrefs ? `${countryName(c)}: Ahrefs position (monthly search volume)` : `${countryName(c)}: Google's average position (impressions)`}
                  className="px-2 py-1.5 text-center text-[11px] min-w-[90px]"
                  style={{
                    background: headerBg,
                    color: HEADER_FG,
                    borderLeft: isMain && ci === 0 ? undefined : border,
                    borderRight: ci === last ? border : undefined,
                    borderBottom: border,
                  }}
                >
                  {sortButton(c, c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trackedNote ? note(trackedNote) : tracked.length === 0 ? note('No tracked keyword matches the filters.') : tracked.map(row)}
            {band(`Also ranking ${ahrefs ? 'in Ahrefs' : 'on Google'} · not tracked · ${alsoTotal.toLocaleString()}`)}
            {alsoTotal === 0 ? note('Nothing to show.') : alsoRanking.map(row)}
          </tbody>
        </table>
      </div>
    </div>
  )
}
