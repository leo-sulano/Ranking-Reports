// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { HOSTNAME_RE, isDays, loadGscKeywords } from './gscKeywords.js'
import { GOOD_ENV, fake, json, setConnection } from './gscTestKit.js'
import { createAdminClient } from './snapshotStore.js'
import { NO_ANSWER } from './gsc.js'

vi.mock('@supabase/supabase-js', async () => (await import('./gscTestKit.js')).supabaseMock)

let fetchMock: ReturnType<typeof vi.fn>
const saved: Record<string, string | undefined> = {}
const NOW = new Date('2026-11-27T12:00:00.000Z')

let sites: Array<{ siteUrl: string; permissionLevel: string }>
let tokenResponse: () => Response

function google(url: unknown, init?: RequestInit): Response {
  const u = String(url)
  if (u.includes('oauth2.googleapis.com/token')) return tokenResponse()
  if (u.endsWith('/webmasters/v3/sites')) return json({ siteEntry: sites })
  const body = JSON.parse(String(init?.body))
  if ((body.dimensions as string[])[0] === 'date') return json({ rows: [{ keys: ['2026-11-25'] }] })
  return json({ rows: [{ keys: ['rooster bet', 'aus'], position: 3.04, clicks: 5, impressions: 100 }] })
}
const load = (domain = 'roostersbet.com', days: 7 | 28 | 90 = 28) =>
  loadGscKeywords(createAdminClient(process.env), domain, days, new Date())

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  for (const k of Object.keys(GOOD_ENV)) { saved[k] = process.env[k]; process.env[k] = GOOD_ENV[k] }
  fake.reset()
  setConnection()
  sites = [{ siteUrl: 'sc-domain:roostersbet.com', permissionLevel: 'siteOwner' }]
  tokenResponse = () => json({ access_token: 'at-secret' })
  fetchMock = vi.fn(async (url: unknown, init?: RequestInit) => google(url, init))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.useRealTimers()
  for (const k of Object.keys(GOOD_ENV)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] }
  vi.unstubAllGlobals()
})

describe('HOSTNAME_RE and isDays', () => {
  it('HOSTNAME_RE accepts and rejects the right hosts', () => {
    for (const ok of ['roostersbet.com', 'a-b.co.uk', 'xn--bcher-kva.example']) expect(HOSTNAME_RE.test(ok)).toBe(true)
    const bad = ['Example.com', 'a_b.com', 'localhost', '-a.com', 'a..com', 'https://a.com', 'a.com/x', 'a.com:80', '1.2.3.4',
      `${'a'.repeat(64)}.com`, `${'a'.repeat(60)}.${'b'.repeat(60)}.${'c'.repeat(60)}.${'d'.repeat(60)}.${'e'.repeat(10)}.com`]
    for (const b of bad) expect(HOSTNAME_RE.test(b), b).toBe(false)
  })
  it('isDays is true for 7, 28, 90 only', () => {
    for (const n of [7, 28, 90]) expect(isDays(n)).toBe(true)
    for (const n of [0, 30, 1, 29, NaN]) expect(isDays(n)).toBe(false)
  })
})

describe('loadGscKeywords', () => {
  it('returns {status:200, body} with the payload for a domain property', async () => {
    const r = await load()
    expect(r).toEqual({
      status: 200,
      body: {
        ok: true, property: 'sc-domain:roostersbet.com', startDate: '2026-10-29', dataUpTo: '2026-11-25', truncated: false,
        rows: [{ query: 'rooster bet', country: 'AU', position: 3, clicks: 5, impressions: 100 }],
      },
    })
  })

  it('serves a fresh cache hit with no Google call', async () => {
    await load()
    fetchMock.mockClear()
    const r = await load()
    expect(r.status).toBe(200)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns 409 not_connected', async () => {
    fake.connection = null
    expect(await load()).toEqual({ status: 409, body: { ok: false, code: 'not_connected' } })
  })

  it('returns 409 reconnect for a broken connection, with no Google call', async () => {
    setConnection('broken')
    expect(await load()).toEqual({ status: 409, body: { ok: false, code: 'reconnect' } })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers property:null, uncached, for a domain Google does not have, and for a non-BP domain', async () => {
    sites = [{ siteUrl: 'sc-domain:other.com', permissionLevel: 'siteOwner' }]
    expect(await load('trybetcasino.io')).toEqual({ status: 200, body: { ok: true, property: null } })
    expect(fake.cache.some((r) => r.domain === 'trybetcasino.io')).toBe(false)
  })

  it('a failed cache write still returns 200', async () => {
    fake.failCacheWrite = true
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await load()
    expect(r.status).toBe(200)
    expect(err.mock.calls.filter((c) => String(c[0]).includes('gsc-keywords'))).toHaveLength(1)
    err.mockRestore()
  })

  it('invalid_grant at token refresh -> 409 reconnect and the connection is broken', async () => {
    tokenResponse = () => json({ error: 'invalid_grant' }, 400)
    expect(await load()).toEqual({ status: 409, body: { ok: false, code: 'reconnect' } })
    expect(fake.connection?.status).toBe('broken')
  })

  it('Google 503 twice -> 502 with the did-not-answer wording', async () => {
    fetchMock.mockImplementation(async (url: unknown, init?: RequestInit) =>
      (String(url).endsWith('/webmasters/v3/sites') ? json({}, 503) : google(url, init)))
    expect(await load()).toEqual({ status: 502, body: { ok: false, error: NO_ANSWER } })
  })
})
