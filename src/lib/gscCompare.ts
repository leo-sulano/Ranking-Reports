// Ahrefs vs Google Search Console, cell by cell, for the "Compare with Google"
// switch on the BP Sites Rankings tab. Ahrefs is one desktop check in the week;
// Google's figure is its average position over the last 7 days, so the two are
// said to agree when they are close, not equal.
import type { GscRow } from '../../api/_lib/gsc.js'
import { normalizeKeyword } from '../../api/_lib/keywordDiscovery.js'
import type { GscKeywordsResult } from './gscApi'
import { parsePosition } from './parser'

/** Positions this close count as the same answer. */
export const AGREE_WITHIN = 3
/** Google's average past this is off page 1, which is what Ahrefs' "not on page 1" says. */
const PAGE_1_LAST = 10

export function gscKey(keyword: string, country: string): string {
  return `${normalizeKeyword(keyword)}|${country.toUpperCase()}`
}

export function gscIndex(rows: GscRow[]): Map<string, GscRow> {
  const index = new Map<string, GscRow>()
  for (const row of rows) index.set(gscKey(row.query, row.country), row)
  return index
}

export type CompareKind = 'agree' | 'differ' | 'no-google' | 'no-ahrefs'
export type CompareCell = { kind: CompareKind; google: GscRow | null }

/** One Ahrefs cell against Google's row for the same search and country. */
export function compareCell(ahrefsPosition: string, google: GscRow | undefined): CompareCell {
  const ahrefs = parsePosition(ahrefsPosition)
  if (ahrefs === null) return { kind: 'no-ahrefs', google: google ?? null }
  // Google leaves rare searches out, so a missing row says nothing about the position.
  if (!google) return { kind: 'no-google', google: null }
  const agrees = ahrefs === 'NR'
    ? google.position > PAGE_1_LAST
    : Math.abs(ahrefs - google.position) <= AGREE_WITHIN
  return { kind: agrees ? 'agree' : 'differ', google }
}

const COMPACT = new Intl.NumberFormat('en', { notation: 'compact', maximumSignificantDigits: 2 })

/** 300, 1.2K, 12K, 1.3M: short enough to sit beside Google's position in a matrix cell. */
export function compactCount(n: number): string {
  return n < 1000 ? String(n) : COMPACT.format(n)
}

export type CompareSummary ={ agree: number; differ: number; noGoogle: number; comparable: number; percent: number | null }

export function summarizeCompare(cells: CompareCell[]): CompareSummary {
  let agree = 0
  let differ = 0
  let noGoogle = 0
  for (const c of cells) {
    if (c.kind === 'agree') agree++
    else if (c.kind === 'differ') differ++
    else if (c.kind === 'no-google') noGoogle++
  }
  const comparable = agree + differ
  return { agree, differ, noGoogle, comparable, percent: comparable ? Math.round((agree / comparable) * 100) : null }
}

/** What one site's Google answer means for the comparison. */
export type SiteGsc =
  | { state: 'loading' }
  | { state: 'ready'; index: Map<string, GscRow>; dataUpTo: string | null; truncated: boolean }
  | { state: 'missing' }
  | { state: 'not_connected' }
  | { state: 'reconnect' }
  | { state: 'error'; message: string }

export function toSiteGsc(result: GscKeywordsResult): SiteGsc {
  if (!result.ok) {
    if (result.code === 'not_connected' || result.code === 'reconnect') return { state: result.code }
    return { state: 'error', message: result.error }
  }
  if (result.property === null) return { state: 'missing' }
  // A cut list (Google's top 25,000 by clicks) can miss a tracked search, so "not in Google's data" is less sure.
  return { state: 'ready', index: gscIndex(result.rows ?? []), dataUpTo: result.dataUpTo ?? null, truncated: result.truncated === true }
}
