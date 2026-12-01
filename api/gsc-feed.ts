import type { VercelRequest, VercelResponse } from '@vercel/node'
import { parseFeedSecrets, matchFeedCaller } from './_lib/feedAuth.js'
import { guardMethod } from './_lib/gscHandler.js'
import { HOSTNAME_RE, isDays, loadGscKeywords } from './_lib/gscKeywords.js'
import { createAdminClient } from './_lib/snapshotStore.js'

// Written as a literal because Vercel does not see a re-exported constant (see api/gsc-keywords.ts).
export const config = { maxDuration: 60 }

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** Server-to-server Search Console feed for TryBet and UK-Sites. Bearer secret per caller, no user session. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!guardMethod(req, res, 'GET')) return

  const callers = parseFeedSecrets(process.env.GSC_FEED_SECRETS)
  if (!callers) {
    return res.status(500).json({ ok: false, error: 'GSC_FEED_SECRETS is not set or malformed. See docs/integrations/gsc.md.' })
  }
  const caller = matchFeedCaller(callers, req.headers?.authorization)
  if (!caller) return res.status(401).json({ ok: false, error: 'Unauthorized' })

  // Mode dispatch starts here: keywords is the only mode so far.
  const domain = String(first(req.query?.domain) ?? '').trim().toLowerCase()
  const days = Number(first(req.query?.days))
  if (!HOSTNAME_RE.test(domain)) return res.status(400).json({ ok: false, error: 'Invalid domain' })
  if (!isDays(days)) return res.status(400).json({ ok: false, error: 'days must be 7, 28 or 90' })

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
