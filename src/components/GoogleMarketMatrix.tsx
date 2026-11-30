import type { ReactNode } from 'react'
import type { MatrixCell, MatrixRow, MatrixSort } from '../lib/gscView'
import { compactCount } from '../lib/gscCompare'
import { countryName } from './CountryFilter'

// Written out in full so Tailwind generates them.
const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' } as const

/**
 * The Google tab's "Our markets" matrix, laid out like the Rankings tab: one row per keyword, a
 * column per market. Each cell is Google's average position with its impressions, and, for
 * tracked keywords, this site's Ahrefs position underneath ("A 1", "A NR"). Tracked keywords come
 * first, then a band and the other searches in the markets. Clicking a header sorts both sections.
 */
export function GoogleMarketMatrix({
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
  const span = markets.length + 2
  const header = (key: string, label: string, align: 'left' | 'center' | 'right', title?: string, sticky = false) => {
    const active = sort.key === key
    return (
      <th
        key={key}
        aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
        title={title}
        className={`px-2 py-2 sm:px-3 font-semibold ${ALIGN[align]} ${sticky ? 'sticky left-0 z-[1] bg-[var(--surface)]' : ''}`}
      >
        <button
          type="button"
          onClick={() => onSort(key)}
          className={`inline-flex items-center gap-1 uppercase tracking-[0.08em] hover:text-[var(--ink)] ${active ? 'text-[var(--ink)]' : ''}`}
        >
          {label}
          <span aria-hidden="true" className={active ? '' : 'opacity-0'}>{active && sort.dir === 'asc' ? '▲' : '▼'}</span>
        </button>
      </th>
    )
  }

  const band = (text: string) => (
    <tr className="border-b border-[var(--border)]">
      <td colSpan={span} className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)] bg-[var(--surface-2)]">
        <span className="sticky left-3">{text}</span>
      </td>
    </tr>
  )
  const note = (text: ReactNode) => (
    <tr className="border-b border-[var(--border)]">
      <td colSpan={span} className="px-3 py-3 text-[12px] text-[var(--muted)]"><span className="sticky left-3">{text}</span></td>
    </tr>
  )

  const cellTip = (c: MatrixCell, country: string) => {
    const google = c.position === null
      ? `${countryName(country)}: Google has no data for this search.`
      : `${countryName(country)}: Google's average position ${c.position.toFixed(1)}, ${(c.clicks ?? 0).toLocaleString()} clicks, ${(c.impressions ?? 0).toLocaleString()} impressions.`
    if (c.ahrefs === null) return google
    const ahrefs = c.ahrefs === 'NR' ? nrText.toLowerCase() : String(c.ahrefs)
    return `${google} Ahrefs${weekLabel ? ` (week of ${weekLabel})` : ''}: ${ahrefs}.`
  }

  const row = (r: MatrixRow) => (
    <tr key={r.query} className="border-b border-[var(--border)] last:border-b-0">
      <td className="sticky left-0 z-[1] bg-[var(--surface)] px-2 py-2 sm:px-3 text-[var(--ink)] whitespace-nowrap">{r.query}</td>
      {markets.map((c) => {
        const cell = r.cells[c]
        return (
          <td key={c} title={cellTip(cell, c)} className="min-w-[84px] border-l border-[var(--border)] px-2 py-1.5 text-center align-middle whitespace-nowrap">
            {cell.position === null
              ? <div className="text-[var(--muted)]">–</div>
              : (
                <div>
                  <span className="font-mono text-[var(--ink)]">{cell.position.toFixed(1)}</span>{' '}
                  <span className="text-[10px] text-[var(--muted)]">({compactCount(cell.impressions ?? 0)})</span>
                </div>
              )}
            {cell.ahrefs !== null && <div className="text-[10px] text-[var(--muted)]">A {cell.ahrefs}</div>}
          </td>
        )
      })}
      <td className="border-l border-[var(--border)] px-2 py-2 sm:px-3 text-right font-mono text-[var(--text-2)]">
        {r.impressions === null ? <span className="text-[var(--muted)]">–</span> : r.impressions.toLocaleString()}
      </td>
    </tr>
  )

  return (
    // shrink-0: inside the tab's scrolling flex column an overflow box could otherwise be squeezed.
    <div className="shrink-0 overflow-x-auto rounded-[10px] border border-[var(--border)] bg-[var(--surface)]">
      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr className="border-b border-[var(--border)] text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">
            {header('query', 'Keyword', 'left', undefined, true)}
            {markets.map((c) => header(c, c, 'center', `${countryName(c)}: Google's average position (impressions)`))}
            {header('impressions', 'Impressions', 'right', 'Total impressions over our markets')}
          </tr>
        </thead>
        <tbody>
          {band(`Tracked in Ahrefs${weekLabel ? ` · week of ${weekLabel}` : ''} · ${tracked.length}`)}
          {trackedNote ? note(trackedNote) : tracked.length === 0 ? note('Nothing matches the filters.') : tracked.map(row)}
          {band(`Also ranking on Google · not tracked · ${alsoTotal.toLocaleString()}`)}
          {alsoTotal === 0 ? note('Nothing to show.') : alsoRanking.map(row)}
        </tbody>
      </table>
    </div>
  )
}
