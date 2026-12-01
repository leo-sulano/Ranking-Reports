import type { VercelRequest, VercelResponse } from '@vercel/node'
import { parseFeedSecrets, matchFeedCaller } from './_lib/feedAuth.js'
import { GscReconnectError, matchProperties } from './_lib/gsc.js'
import {
  NOT_CONNECTED_BODY, RECONNECT_BODY, cachedSites, gscFailure, googleAccess, guardMethod, markIfRejected, withRetry,
} from './_lib/gscHandler.js'
import { HOSTNAME_RE, isDays, loadGscKeywords } from './_lib/gscKeywords.js'
import { createAdminClient, type AdminClient } from './_lib/snapshotStore.js'

// Written as a literal because Vercel does not see a re-exported constant (see api/gsc-keywords.ts).
export const config = { maxDuration: 60 }

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** Parses ?coverage=: trimmed, lower-cased, de-duplicated in first-seen order. null when not 1 to 100 valid hosts. */
function parseCoverage(raw: string): string[] | null {
  const hosts = [...new Set(raw.split(',').map((h) => h.trim().toLowerCase()).filter(Boolean))]
  if (hosts.length < 1 || hosts.length > 100 || !hosts.every((h) => HOSTNAME_RE.test(h))) return null
  return hosts
}

/** Which Search Console properties match each host, from the cached site list. Never throws. */
async function loadCoverage(db: AdminClient, hosts: string[], now: Date): Promise<{ status: number; body: unknown }> {
  try {
    const out = await withRetry(async () => {
      const a = await googleAccess(db)
      if (a.kind === 'not_connected') return 'not_connected' as const
      if (a.kind === 'broken') return 'broken' as const
      const sites = await cachedSites(db, a.token, now)
      return hosts.map((domain) => ({ domain, properties: matchProperties(domain, sites) }))
    })
    if (out === 'not_connected') return { status: 409, body: NOT_CONNECTED_BODY }
    if (out === 'broken') return { status: 409, body: RECONNECT_BODY }
    return { status: 200, body: { ok: true, coverage: out } }
  } catch (err) {
    if (err instanceof GscReconnectError) {
      await markIfRejected(db, err)
      return { status: 409, body: RECONNECT_BODY }
    }
    const failure = gscFailure(err)
    if (failure) return { status: failure.status, body: { ok: false, error: failure.error } }
    return { status: 500, body: { ok: false, error: (err as Error).message } }
  }
}

/** Server-to-server Search Console feed for TryBet and UK-Sites. Bearer secret per caller, no user session. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!guardMethod(req, res, 'GET')) return

  const callers = parseFeedSecrets(process.env.GSC_FEED_SECRETS)
  if (!callers) {
    return res.status(500).json({ ok: false, error: 'GSC_FEED_SECRETS is not set or malformed. See docs/integrations/gsc.md.' })
  }
  const caller = matchFeedCaller(callers, req.headers?.authorization)
  if (!caller) {
    console.log('[gsc-feed] unauthorized')
    return res.status(401).json({ ok: false, error: 'Unauthorized' })
  }

  // Mode dispatch: coverage wins when both are given.
  const coverageRaw = first(req.query?.coverage)
  if (coverageRaw !== undefined) {
    const hosts = parseCoverage(String(coverageRaw))
    if (!hosts) {
      console.log(`[gsc-feed] ${caller} rejected coverage`)
      return res.status(400).json({ ok: false, error: 'coverage takes 1 to 100 valid host names' })
    }
    let cdb
    try {
      cdb = createAdminClient(process.env)
    } catch (err) {
      return res.status(500).json({ ok: false, error: (err as Error).message })
    }
    console.log(`[gsc-feed] ${caller} coverage ${hosts.length} sites`)
    const c = await loadCoverage(cdb, hosts, new Date())
    res.setHeader('Cache-Control', 'no-store')
    return res.status(c.status).json(c.body)
  }

  const domain = String(first(req.query?.domain) ?? '').trim().toLowerCase()
  const days = Number(first(req.query?.days))
  if (!HOSTNAME_RE.test(domain) || !isDays(days)) {
    console.log(`[gsc-feed] ${caller} rejected keywords`)
    if (!HOSTNAME_RE.test(domain)) return res.status(400).json({ ok: false, error: 'Invalid domain' })
    return res.status(400).json({ ok: false, error: 'days must be 7, 28 or 90' })
  }

  let db
  try {
    db = createAdminClient(process.env)
  } catch (err) {
    return res.status(500).json({ ok: false, error: (err as Error).message })
  }
  console.log(`[gsc-feed] ${caller} keywords ${domain}`)
  const r = await loadGscKeywords(db, domain, days, new Date(), 'gsc-feed')
  return res.status(r.status).json(r.body)
}
