import { useEffect, useRef, useState } from 'react'
import { fetchGscKeywords } from './gscApi'
import { toSiteGsc, type SiteGsc } from './gscCompare'

/** A result worth keeping when the switch goes off; anything else is asked again next time. */
const settled = (s: SiteGsc | undefined) => s?.state === 'ready' || s?.state === 'missing'

/**
 * Google's last 7 days for each domain, asked once per domain while `enabled`.
 * The server caches each answer for 6 hours, so turning the switch back on is cheap.
 */
export function useGscCompare(domains: string[], enabled: boolean): Record<string, SiteGsc> {
  const [sites, setSites] = useState<Record<string, SiteGsc>>({})
  const sitesRef = useRef(sites)
  sitesRef.current = sites
  const asked = useRef(new Set<string>())
  const ctrl = useRef<AbortController | null>(null)

  // On unmount, cancel and forget what was asked: a remount (StrictMode does one in development)
  // must ask again, or the sites would stay "loading" for good.
  useEffect(() => () => {
    ctrl.current?.abort()
    ctrl.current = null
    asked.current = new Set()
  }, [])

  const key = domains.join(',')
  useEffect(() => {
    if (!enabled) {
      // Stop what is in flight and forget failures, so switching on again retries them.
      ctrl.current?.abort()
      ctrl.current = null
      const keep: Record<string, SiteGsc> = {}
      for (const [d, s] of Object.entries(sitesRef.current)) if (settled(s)) keep[d] = s
      asked.current = new Set(Object.keys(keep))
      setSites(keep)
      return
    }
    if (!ctrl.current) ctrl.current = new AbortController()
    const signal = ctrl.current.signal
    for (const d of domains) {
      if (asked.current.has(d)) continue
      asked.current.add(d)
      setSites((s) => ({ ...s, [d]: { state: 'loading' } }))
      fetchGscKeywords(d, 7, signal)
        .then((res) => { if (!signal.aborted) setSites((s) => ({ ...s, [d]: toSiteGsc(res) })) })
        .catch(() => {
          if (!signal.aborted) setSites((s) => ({ ...s, [d]: { state: 'error', message: 'Could not reach the dashboard server.' } }))
        })
    }
    // `key` stands for `domains`, so a new array with the same sites does not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key])

  return sites
}
