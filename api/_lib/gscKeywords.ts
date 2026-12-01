import {
  GscReconnectError, ROW_LIMIT, capMerged, latestDataDate, matchProperties, mergeRows, queryRows,
  type GscRow,
} from './gsc.js'
import { readCache, writeCache } from './gscStore.js'
import {
  KEYWORDS_TTL_MS, NOT_CONNECTED_BODY, RECONNECT_BODY, cachedSites, gscFailure, googleAccess, markIfRejected, withRetry,
} from './gscHandler.js'
import type { AdminClient } from './snapshotStore.js'

const DAY = 86_400_000
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export type KeywordsPayload = {
  ok: true
  property: string | null
  startDate?: string | null
  dataUpTo?: string | null
  truncated?: boolean
  rows?: GscRow[]
}

export type KeywordsResult = {
  status: number
  body: KeywordsPayload | typeof NOT_CONNECTED_BODY | typeof RECONNECT_BODY | { ok: false; error: string }
}

/** A lower-case DNS hostname: no scheme, path, port or IP literal. */
export const HOSTNAME_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

export const isDays = (n: number): n is 7 | 28 | 90 => n === 7 || n === 28 || n === 90

/** One site's Google queries for the last 7, 28 or 90 days, cached for 6 hours. Never throws. */
export async function loadGscKeywords(
  db: AdminClient, domain: string, days: 7 | 28 | 90, now: Date, logTag = 'gsc-keywords',
): Promise<KeywordsResult> {
  try {
    const hit = await readCache<KeywordsPayload>(db, domain, days, KEYWORDS_TTL_MS, now)
    if (hit) return { status: 200, body: hit }

    const payload = await withRetry(async (): Promise<KeywordsPayload | 'not_connected' | 'broken'> => {
      const a = await googleAccess(db)
      if (a.kind === 'not_connected') return 'not_connected'
      if (a.kind === 'broken') return 'broken'
      const properties = matchProperties(domain, await cachedSites(db, a.token, now))
      if (properties.length === 0) return { ok: true, property: null }
      const property = properties.join(' + ')
      // The 7-day check finds Google's latest data day. A site with nothing in the last week (an alias
      // domain, say) may still have data in the chosen period, so then try the day Google normally has.
      const dataUpTo = (await latestDataDate(fetch, a.token, properties[0], now)) ?? ymd(now.getTime() - 3 * DAY)
      const startDate = ymd(Date.parse(dataUpTo) - (days - 1) * DAY)
      const parts = await Promise.all(properties.map((p) => queryRows(fetch, a.token, p, startDate, dataUpTo)))
      if (parts.every((p) => p.rows.length === 0)) {
        return { ok: true, property, startDate: null, dataUpTo: null, truncated: false, rows: [] }
      }
      const capped = parts.length === 1 ? { rows: parts[0].rows, cut: false } : capMerged(mergeRows(parts.map((p) => p.rows)))
      return {
        ok: true,
        property,
        startDate,
        dataUpTo,
        truncated: capped.cut || parts.some((p) => p.truncated || p.rows.length === ROW_LIMIT),
        rows: capped.rows,
      }
    })

    if (payload === 'not_connected') return { status: 409, body: NOT_CONNECTED_BODY }
    if (payload === 'broken') return { status: 409, body: RECONNECT_BODY }
    // A site that is not in the connected account is not cached: the site list is only cached for an
    // hour, and the answer must follow it. A failed cache write must not turn a good answer into a 500.
    if (payload.property !== null) {
      try {
        await writeCache(db, domain, days, payload, now)
      } catch (err) {
        console.error(`[${logTag}] cache write failed:`, (err as Error).message)
      }
    }
    return { status: 200, body: payload }
  } catch (err) {
    // googleAccess has already marked the connection broken for a refresh invalid_grant; a Search
    // Console 401 is marked here.
    if (err instanceof GscReconnectError) {
      await markIfRejected(db, err)
      return { status: 409, body: RECONNECT_BODY }
    }
    const failure = gscFailure(err)
    if (failure) return { status: failure.status, body: { ok: false, error: failure.error } }
    return { status: 500, body: { ok: false, error: (err as Error).message } }
  }
}
