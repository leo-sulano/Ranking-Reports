import type { VercelRequest, VercelResponse } from '@vercel/node'
import { DOMAIN_TO_BRAND } from './_lib/brands.js'
import { gate, guardMethod } from './_lib/gscHandler.js'
import { isDays, loadGscKeywords } from './_lib/gscKeywords.js'

// 60 s so the timeout budget in api/_lib/gsc.ts (TIMEOUT: 5+5+4+12 s an attempt, one retry = 52 s) can run;
// Vercel's default is 10-15 s. Written as a literal because Vercel does not see a re-exported constant.
export const config = { maxDuration: 60 }

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** One site's Google queries for the last 7, 28 or 90 days, cached for 6 hours. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!guardMethod(req, res, 'GET')) return
  const g = await gate(req, res)
  if (!g) return

  const domain = String(first(req.query?.domain) ?? '').trim().toLowerCase()
  const days = Number(first(req.query?.days))
  if (!Object.prototype.hasOwnProperty.call(DOMAIN_TO_BRAND, domain)) {
    return res.status(400).json({ ok: false, error: 'Unknown domain' })
  }
  if (!isDays(days)) {
    return res.status(400).json({ ok: false, error: 'days must be 7, 28 or 90' })
  }

  const r = await loadGscKeywords(g.db, domain, days, new Date())
  return res.status(r.status).json(r.body)
}
