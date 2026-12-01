/**
 * Bearer-secret auth for api/gsc-feed.ts (server-to-server callers: TryBet, UK-Sites).
 * Server-only. Nothing here returns or logs a secret.
 */
import { createHash, timingSafeEqual } from 'node:crypto'

export type FeedCaller = { name: string; secret: string }

const MIN_SECRET = 32

/** `name:secret,name:secret` -> callers, or null (fail closed) when unset or any entry is malformed. */
export function parseFeedSecrets(raw: string | undefined): FeedCaller[] | null {
  if (!raw || !raw.trim()) return null
  const callers: FeedCaller[] = []
  for (const entry of raw.split(',')) {
    const i = entry.indexOf(':')
    if (i < 0) return null
    const name = entry.slice(0, i).trim()
    const secret = entry.slice(i + 1).trim()
    if (!name || secret.length < MIN_SECRET) return null
    if (callers.some((c) => c.name === name)) return null
    callers.push({ name, secret })
  }
  return callers
}

const digest = (s: string) => createHash('sha256').update(s, 'utf8').digest()

/** The matched caller's name, or null. Compares against every caller, with no early return. */
export function matchFeedCaller(callers: FeedCaller[], authorization: string | undefined): string | null {
  const m = /^Bearer (.+)$/.exec(authorization ?? '')
  const token = m ? m[1].trim() : ''
  // Digests are always 32 bytes, so timingSafeEqual gets equal-length buffers whatever the token's length.
  const tokenDigest = digest(token)
  let matched: string | null = null
  for (const c of callers) {
    const ok = timingSafeEqual(tokenDigest, digest(c.secret))
    if (ok && token.length > 0 && matched === null) matched = c.name
  }
  return matched
}
