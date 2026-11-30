import { useCallback, useEffect, useMemo, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import type { Brand, RROutletContext, Snapshot } from '../types'
import { fetchGscKeywords, startGscConnect, type GscKeywordsResult } from '../lib/gscApi'
import {
  DEFAULT_MATRIX_SORT, DEFAULT_SORT, PAGE_STEP, buildMarketView, countriesOf, defaultSite, filterMatrix, filterView,
  nextMatrixSort, nextSort, readGscParams, reportedBpDomains, sortMatrix, sortView,
  type GscDays, type MatrixSort, type Sort, type SortKey, type ViewRow,
} from '../lib/gscView'
import { brandCountries } from '../lib/brands'
import { nrLabelFor } from '../lib/nrLabel'
import { formatDisplayDate } from '../lib/parser'
import { CountryFilter, countryName } from './CountryFilter'
import { GoogleMarketMatrix } from './GoogleMarketMatrix'

const AVG_POSITION_TIP =
  "Google's average position over the period, weighted by how often the site was shown. It is not a single check like the Rankings tab."

const FIELD =
  'rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[12px] text-[var(--ink)] hover:border-[var(--border-strong)]'

type Load =
  | { status: 'loading' }
  | { status: 'done'; result: GscKeywordsResult }

export function RealKeywordsTab({
  brand,
  latest,
  domainFilter,
  onBack,
}: {
  brand: Brand
  /** The latest Ahrefs week for this brand: its keywords are the matrix's "Tracked in Ahrefs" rows. */
  latest: Snapshot | null
  domainFilter?: string
  onBack: () => void
}) {
  const { isAdmin, snapshotsLoading } = useOutletContext<RROutletContext>()
  const [searchParams, setSearchParams] = useSearchParams()
  const { gsite, days } = readGscParams(searchParams)
  const site = defaultSite(brand, domainFilter, searchParams.get('site'), gsite)
  const sites = useMemo(() => reportedBpDomains(brand), [brand])

  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [countries, setCountries] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [page1, setPage1] = useState(false)
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT)
  const [matrixSort, setMatrixSort] = useState<MatrixSort>(DEFAULT_MATRIX_SORT)
  const [shown, setShown] = useState(PAGE_STEP)
  const [shownMatrix, setShownMatrix] = useState(PAGE_STEP)
  const [connectError, setConnectError] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)

  const setView = useCallback(
    (nextSite: string, nextDays: GscDays) => {
      const next = new URLSearchParams(searchParams)
      next.set('gsite', nextSite)
      next.set('days', String(nextDays))
      setSearchParams(next, { replace: true })
    },
    [searchParams, setSearchParams],
  )

  // Fetch on mount and on a site or period change; the previous request is aborted.
  useEffect(() => {
    const ctrl = new AbortController()
    setLoad({ status: 'loading' })
    fetchGscKeywords(site, days, ctrl.signal).then(
      (result) => { if (!ctrl.signal.aborted) setLoad({ status: 'done', result }) },
      () => {
        if (!ctrl.signal.aborted) {
          setLoad({ status: 'done', result: { ok: false, error: 'Could not reach the dashboard server.' } })
        }
      },
    )
    return () => ctrl.abort()
  }, [site, days, attempt])

  // A new site starts with clean filters.
  useEffect(() => {
    setCountries([])
    setSearch('')
    setPage1(false)
  }, [site])
  useEffect(() => setShown(PAGE_STEP), [countries, search, page1, sort, site, days])
  useEffect(() => setShownMatrix(PAGE_STEP), [search, page1, matrixSort, site, days])

  const result = load.status === 'done' && load.result.ok ? load.result : null
  const allRows = result?.rows
  // Like the Rankings tab: a matrix of our markets (tracked keywords first, with the Ahrefs
  // position), then the searches in every other country as a list.
  const markets = useMemo(() => brandCountries(brand), [brand])
  const view = useMemo(
    () => buildMarketView(allRows ?? [], latest?.records ?? [], site, markets),
    [allRows, latest, site, markets],
  )
  const matrixTracked = useMemo(() => sortMatrix(filterMatrix(view.tracked, { search, page1 }), matrixSort), [view, search, page1, matrixSort])
  const matrixAlso = useMemo(() => sortMatrix(filterMatrix(view.alsoRanking, { search, page1 }), matrixSort), [view, search, page1, matrixSort])
  const countryList = useMemo(() => countriesOf((allRows ?? []).filter((r) => !markets.includes(r.country))), [allRows, markets])
  const otherRows = useMemo(
    () => sortView(filterView(view.otherCountries, { countries, search, page1 }), sort),
    [view, countries, search, page1, sort],
  )
  const nrText = latest ? nrLabelFor(latest).text : 'Not on page 1'
  const onSort = (key: SortKey) => setSort((s) => nextSort(s, key))
  const trackedNote = view.tracked.length > 0
    ? null
    : latest
      ? `No Ahrefs keywords are tracked for ${site}.`
      : snapshotsLoading
        ? 'Loading the Ahrefs week…'
        : 'No Ahrefs week is loaded for this brand yet.'

  async function connect() {
    setConnecting(true)
    setConnectError(null)
    try {
      window.location.assign(await startGscConnect())
    } catch (err) {
      setConnectError(`Couldn't start the connection: ${err instanceof Error ? err.message : 'unknown error'}`)
      setConnecting(false)
    }
  }

  const header = (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Site" className={FIELD} value={site} onChange={(e) => setView(e.target.value, days)}>
        {sites.map((d) => <option key={d} value={d}>{d}</option>)}
      </select>
      <select
        aria-label="Period"
        className={FIELD}
        value={days}
        onChange={(e) => setView(site, Number(e.target.value) as GscDays)}
      >
        {[7, 28, 90].map((d) => <option key={d} value={d}>Last {d} days</option>)}
      </select>
      {result?.dataUpTo && (
        <span className="font-mono text-[11px] text-[var(--muted)]">
          Google data up to {formatDisplayDate(result.dataUpTo.slice(0, 10))}
        </span>
      )}
    </div>
  )

  const note = (text: string, action?: React.ReactNode) => (
    <div className="flex flex-col items-start gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4">
      <p className="text-[12px] text-[var(--text-2)]">{text}</p>
      {action}
    </div>
  )

  const connectBlock = (text: string) =>
    isAdmin
      ? note(text, (
        <>
          <button
            onClick={connect}
            disabled={connecting}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-[12px] font-semibold text-[var(--ink)] hover:border-[var(--border-strong)] disabled:opacity-60"
          >
            Connect Google Search Console
          </button>
          {connectError && <p className="text-[12px] text-[var(--muted)]">{connectError}</p>}
        </>
      ))
      : note(text)

  let body: React.ReactNode
  if (load.status === 'loading') {
    body = <p className="text-[12px] text-[var(--muted)]">Loading Google Search Console data…</p>
  } else if (!load.result.ok) {
    const r = load.result
    if (r.code === 'not_connected') body = connectBlock("Google Search Console isn't connected yet")
    else if (r.code === 'reconnect') body = connectBlock('The Google connection stopped working')
    else {
      body = note(
        r.error || 'Something went wrong loading the Google data.',
        <button
          onClick={() => setAttempt((n) => n + 1)}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-[12px] font-semibold text-[var(--ink)] hover:border-[var(--border-strong)]"
        >
          Try again
        </button>,
      )
    }
  } else if (load.result.property === null) {
    body = note(`${site} isn't in the connected Search Console account`)
  } else if (!allRows || allRows.length === 0) {
    body = note(`Google shows no searches for this site in the last ${days} days`)
  } else {
    body = (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label="Search keywords"
            placeholder="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${FIELD} w-full sm:w-56`}
          />
          <label className="flex items-center gap-1.5 text-[12px] text-[var(--text-2)]">
            <input type="checkbox" checked={page1} onChange={(e) => setPage1(e.target.checked)} />
            Page 1 only
          </label>
          <span className="font-mono text-[11px] text-[var(--muted)] sm:ml-auto">
            {(matrixTracked.length + matrixAlso.length).toLocaleString()} keywords in our markets · {otherRows.length.toLocaleString()} searches elsewhere
          </span>
        </div>
        {result?.truncated && (
          <p className="text-[12px] text-[var(--muted)]">Showing the top 25,000 searches by clicks</p>
        )}

        <SectionTitle title="Our markets" detail={markets.join(', ')} />
        <p className="text-[11px] text-[var(--muted)]">
          Each cell is Google's average position, with its impressions in brackets.
          {latest && ` "A" is this site's Ahrefs position in the week of ${latest.displayDate}; NR means ${nrText.toLowerCase()}.`}
        </p>
        <GoogleMarketMatrix
          markets={markets}
          tracked={matrixTracked}
          alsoRanking={matrixAlso.slice(0, shownMatrix)}
          alsoTotal={matrixAlso.length}
          sort={matrixSort}
          onSort={(key) => setMatrixSort((s) => nextMatrixSort(s, key))}
          weekLabel={latest?.displayDate ?? null}
          nrText={nrText}
          trackedNote={trackedNote}
        />
        {matrixAlso.length > shownMatrix && (
          <ShowMore onClick={() => setShownMatrix((n) => n + PAGE_STEP)} />
        )}

        <SectionTitle title="Other countries · not tracked" detail={view.otherCountries.length > 0 ? otherRows.length.toLocaleString() : null} />
        {view.otherCountries.length === 0 ? (
          <p className="text-[12px] text-[var(--muted)]">Google shows no searches for this site outside our markets.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <CountryFilter options={countryList} selected={countries} markets={[]} onChange={setCountries} />
            </div>
            <KeywordTable rows={otherRows.slice(0, shown)} withAhrefs={false} nrText={nrText} sort={sort} onSort={onSort} />
            {otherRows.length > shown && <ShowMore onClick={() => setShown((n) => n + PAGE_STEP)} />}
          </>
        )}
      </>
    )
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 overflow-auto px-3 pb-7 pt-4 sm:px-7">
      {/* The same back link and brand name as the Rankings tab's header (BrandView in BPSites.tsx). */}
      <div className="flex items-center gap-2">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-[11px] text-[var(--muted)] hover:text-[var(--text-2)] transition-colors mr-1"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          All brands
        </button>

        <h1 className="font-display text-[20px] tracking-wider text-[var(--ink)] leading-none">{brand.name}</h1>
      </div>
      {header}
      {body}
    </div>
  )
}

function ShowMore({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="self-start rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[12px] font-semibold text-[var(--text-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
    >
      Show more
    </button>
  )
}

function SectionTitle({ title, detail }: { title: string; detail: string | null }) {
  return (
    <h2 className="mt-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
      {title}
      {detail && <span className="font-normal normal-case tracking-normal"> · {detail}</span>}
    </h2>
  )
}

const COLUMNS: { key: SortKey; label: string; numeric: boolean; ahrefsOnly?: boolean; title?: string }[] = [
  { key: 'query', label: 'Search', numeric: false },
  { key: 'country', label: 'Country', numeric: false },
  { key: 'ahrefs', label: 'Ahrefs', numeric: true, ahrefsOnly: true, title: "This site's position in the latest Ahrefs week" },
  { key: 'position', label: 'Avg position', numeric: true, title: AVG_POSITION_TIP },
  { key: 'clicks', label: 'Clicks', numeric: true },
  { key: 'impressions', label: 'Impressions', numeric: true },
]

/** One of the two tables. Clicking a header sorts both (the sort is shared). */
function KeywordTable({
  rows,
  withAhrefs,
  nrText,
  sort,
  onSort,
}: {
  rows: ViewRow[]
  withAhrefs: boolean
  nrText: string
  sort: Sort
  onSort: (key: SortKey) => void
}) {
  const cols = COLUMNS.filter((c) => withAhrefs || !c.ahrefsOnly)
  const dash = <span className="text-[var(--muted)]">–</span>
  // shrink-0: in the tab's scrolling flex column an overflow box may otherwise be squeezed to a
  // short, separately scrolling strip.
  return (
    <div className="shrink-0 overflow-x-auto rounded-[10px] border border-[var(--border)] bg-[var(--surface)]">
      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr className="border-b border-[var(--border)] text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">
            {cols.map((c) => {
              const active = sort.key === c.key
              return (
                <th
                  key={c.key}
                  aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                  className={`px-2 py-2 sm:px-3 font-semibold ${c.numeric ? 'text-right' : 'text-left'}`}
                  title={c.title}
                >
                  <button
                    type="button"
                    onClick={() => onSort(c.key)}
                    className={`inline-flex items-center gap-1 uppercase tracking-[0.08em] hover:text-[var(--ink)] ${active ? 'text-[var(--ink)]' : ''}`}
                  >
                    {c.label}
                    <span aria-hidden="true" className={active ? '' : 'opacity-0'}>{active && sort.dir === 'asc' ? '▲' : '▼'}</span>
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.query}|${r.country}`} className="border-b border-[var(--border)] last:border-b-0">
              <td className="px-2 py-2 sm:px-3 text-[var(--ink)]">{r.query}</td>
              <td className="px-2 py-2 sm:px-3 font-mono text-[var(--text-2)]" title={countryName(r.country)}>{r.country}</td>
              {withAhrefs && (
                <td className="px-2 py-2 sm:px-3 text-right font-mono text-[var(--ink)] whitespace-nowrap">
                  {r.ahrefs === null ? dash : r.ahrefs === 'NR' ? <span className="font-sans text-[11px] text-[var(--text-2)]">{nrText}</span> : r.ahrefs}
                </td>
              )}
              <td className="px-2 py-2 sm:px-3 text-right font-mono text-[var(--ink)]">{r.position === null ? dash : r.position.toFixed(1)}</td>
              <td className="px-2 py-2 sm:px-3 text-right font-mono text-[var(--text-2)]">{r.clicks === null ? dash : r.clicks.toLocaleString()}</td>
              <td className="px-2 py-2 sm:px-3 text-right font-mono text-[var(--text-2)]">{r.impressions === null ? dash : r.impressions.toLocaleString()}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={cols.length} className="px-3 py-4 text-[var(--muted)]">Nothing matches the filters.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
