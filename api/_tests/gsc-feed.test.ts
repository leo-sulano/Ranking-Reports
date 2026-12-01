// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import handler from '../gsc-feed.js'
import keywordsHandler from '../gsc-keywords.js'
import { GOOD_ENV, fake, json, makeReq, makeRes, setConnection } from '../_lib/gscTestKit.js'

vi.mock('@supabase/supabase-js', async () => (await import('../_lib/gscTestKit.js')).supabaseMock)

const T = 't'.repeat(40)
const U = 'u'.repeat(40)
const SECRETS = `trybet:${T},uksites:${U}`
const NOW = new Date('2026-11-27T12:00:00.000Z')
const ENV: Record<string, string> = { ...GOOD_ENV, GSC_FEED_SECRETS: SECRETS }

let fetchMock: ReturnType<typeof vi.fn>
const saved: Record<string, string | undefined> = {}
let sites: Array<{ siteUrl: string; permissionLevel: string }>
let dateRows: unknown[]
let tokenResponse: () => Response

function google(url: unknown, init?: RequestInit): Response {
  const u = String(url)
  if (u.includes('oauth2.googleapis.com/token')) return tokenResponse()
  if (u.endsWith('/webmasters/v3/sites')) return json({ siteEntry: sites })
  const body = JSON.parse(String(init?.body))
  if ((body.dimensions as string[])[0] === 'date') return json({ rows: dateRows })
  return json({ rows: [{ keys: ['rooster bet', 'aus'], position: 3.04, clicks: 5, impressions: 100 }] })
}
const bearer = (s = T) => ({ authorization: `Bearer ${s}` })
const get = async (query: Record<string, string>, headers: Record<string, string> = bearer()) => {
  const res = makeRes()
  await handler(makeReq('GET', query, headers), res as never)
  return res
}
const hit = { domain: 'roostersbet.com', days: '28' }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  for (const k of Object.keys(ENV)) { saved[k] = process.env[k]; process.env[k] = ENV[k] }
  fake.reset()
  setConnection()
  sites = [{ siteUrl: 'sc-domain:roostersbet.com', permissionLevel: 'siteOwner' },
    { siteUrl: 'sc-domain:trybetcasino.io', permissionLevel: 'siteOwner' }]
  dateRows = [{ keys: ['2026-11-25'] }]
  tokenResponse = () => json({ access_token: 'at-secret' })
  fetchMock = vi.fn(async (url: unknown, init?: RequestInit) => google(url, init))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.useRealTimers()
  for (const k of Object.keys(ENV)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] }
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('api/gsc-feed auth and keywords mode', () => {
  it('exports maxDuration 60 as a literal in its source', () => {
    expect(readFileSync(new URL('../gsc-feed.ts', import.meta.url), 'utf8')).toMatch(/export const config = \{ maxDuration: 60 \}/)
  })

  it('405 with Allow: GET for POST', async () => {
    const res = makeRes()
    await handler(makeReq('POST', hit, bearer()), res as never)
    expect(res.statusCode).toBe(405)
    expect(res.headers.Allow).toBe('GET')
  })

  it.each([['unset', undefined], ['empty', ''], ['malformed', 'trybet:short']])(
    '500 with the operator wording when GSC_FEED_SECRETS is %s', async (_n, v) => {
      if (v === undefined) delete process.env.GSC_FEED_SECRETS; else process.env.GSC_FEED_SECRETS = v
      const res = await get(hit)
      expect(res.statusCode).toBe(500)
      expect(res.body).toEqual({ ok: false, error: 'GSC_FEED_SECRETS is not set or malformed. See docs/integrations/gsc.md.' })
      expect(fetchMock).not.toHaveBeenCalled()
    })

  it('401 for no header, wrong secret, a Supabase JWT as bearer; no Google call, no db call', async () => {
    for (const h of [{}, bearer('x'.repeat(40)), bearer('eyJhbGciOi.eyJzdWIi.sig')]) {
      fake.writes.length = 0
      const res = await get(hit, h)
      expect(res.statusCode).toBe(401)
      expect(res.body).toEqual({ ok: false, error: 'Unauthorized' })
      expect(fake.writes).toEqual([])
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('400s bad domain and days without touching Google; lower-cases a mixed-case domain', async () => {
    for (const bad of [{ domain: '', days: '28' }, { domain: 'a.com/x', days: '28' }, { domain: 'localhost', days: '28' },
      { domain: 'roostersbet.com', days: '30' }, { domain: 'roostersbet.com', days: '' }, { days: '28' }]) {
      const res = await get(bad as Record<string, string>)
      expect(res.statusCode).toBe(400)
    }
    expect((await get({ domain: 'a.com/x', days: '28' })).body).toEqual({ ok: false, error: 'Invalid domain' })
    expect((await get({ domain: 'roostersbet.com', days: '30' })).body).toEqual({ ok: false, error: 'days must be 7, 28 or 90' })
    expect(fetchMock).not.toHaveBeenCalled()
    const ok = await get({ domain: ' Roostersbet.COM ', days: '28' })
    expect(ok.statusCode).toBe(200)
    expect(ok.body.property).toBe('sc-domain:roostersbet.com')
  })

  it.each(['roostersbet.com', 'trybetcasino.io'])('200 payload equals the gsc-keywords payload shape for %s', async (domain) => {
    const feed = await get({ domain, days: '28' })
    expect(feed.statusCode).toBe(200)
    expect(feed.body).toEqual({
      ok: true, property: `sc-domain:${domain}`, startDate: '2026-10-29', dataUpTo: '2026-11-25', truncated: false,
      rows: [{ query: 'rooster bet', country: 'AU', position: 3, clicks: 5, impressions: 100 }],
    })
    if (domain === 'roostersbet.com') {
      fake.cache.length = 0
      const res = makeRes()
      await keywordsHandler(makeReq('GET', hit), res as never)
      expect(feed.body).toEqual(res.body)
    }
  })

  it('property:null for a domain Google does not have', async () => {
    const res = await get({ domain: 'nothere.com', days: '28' })
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ ok: true, property: null })
  })

  it('409 not_connected and reconnect pass through', async () => {
    fake.connection = null
    let res = await get(hit)
    expect([res.statusCode, res.body]).toEqual([409, { ok: false, code: 'not_connected' }])
    setConnection('broken')
    res = await get(hit)
    expect([res.statusCode, res.body]).toEqual([409, { ok: false, code: 'reconnect' }])
  })

  it('shares gsc_cache with gsc-keywords: writes the row, then no Google call', async () => {
    await get(hit)
    expect(fake.cache.some((r) => r.domain === 'roostersbet.com' && r.days === 28)).toBe(true)
    fetchMock.mockClear()
    const res = await get(hit)
    expect(res.statusCode).toBe(200)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('502 and 500 operator errors pass through', async () => {
    fetchMock.mockImplementation(async (url: unknown, init?: RequestInit) =>
      (String(url).endsWith('/webmasters/v3/sites') ? json({}, 429) : google(url, init)))
    let res = await get(hit)
    expect([res.statusCode, res.body.error]).toEqual([502, 'Google Search Console did not answer. Try again in a minute.'])
    fetchMock.mockImplementation(async (url: unknown, init?: RequestInit) => google(url, init))
    delete process.env.GSC_TOKEN_KEY
    res = await get(hit)
    expect(res.statusCode).toBe(500)
    expect(res.body.error).toContain('GSC_TOKEN_KEY')
  })

  it('logs one [gsc-feed] line and no response or log contains a secret', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const ok = await get({ domain: 'trybetcasino.io', days: '28' })
    const bad = await get(hit, bearer('x'.repeat(40)))
    process.env.GSC_FEED_SECRETS = 'trybet:short'
    const cfg = await get(hit)
    expect(log.mock.calls.filter((c) => String(c[0]) === '[gsc-feed] trybet keywords trybetcasino.io')).toHaveLength(1)
    const all = JSON.stringify([log.mock.calls, err.mock.calls, ok.body, bad.body, cfg.body])
    expect(all).not.toContain(T)
    expect(all).not.toContain(U)
  })
})

describe('api/gsc-feed coverage mode', () => {
  const cov = (coverage: string, headers?: Record<string, string>) => get({ coverage }, headers)
  const sitesCalls = () => fetchMock.mock.calls.filter((c) => String(c[0]).endsWith('/webmasters/v3/sites')).length

  it('coverage answers properties per domain in request order (root property, or the domain property wins)', async () => {
    sites = [
      { siteUrl: 'sc-domain:x.com', permissionLevel: 'siteOwner' }, { siteUrl: 'https://x.com/', permissionLevel: 'siteOwner' },
      { siteUrl: 'https://y.com/', permissionLevel: 'siteOwner' }, { siteUrl: 'https://www.y.com/', permissionLevel: 'siteOwner' },
      { siteUrl: 'https://y.com/au/', permissionLevel: 'siteOwner' },
    ]
    const res = await cov('www.x.com,y.com')
    expect(res.statusCode).toBe(200)
    expect(res.headers['Cache-Control']).toBe('no-store')
    expect(res.body).toEqual({ ok: true, coverage: [
      { domain: 'www.x.com', properties: ['sc-domain:x.com'] },
      { domain: 'y.com', properties: ['https://y.com/', 'https://www.y.com/'] },
    ] })
  })

  it('a domain with no property gets properties: []', async () => {
    const res = await cov('roostersbet.com,nothere.com')
    expect(res.body).toEqual({ ok: true, coverage: [
      { domain: 'roostersbet.com', properties: ['sc-domain:roostersbet.com'] }, { domain: 'nothere.com', properties: [] },
    ] })
  })

  it('duplicates and case are normalised', async () => {
    const res = await cov(' RoostersBet.com, ,trybetcasino.io,roostersbet.com,')
    expect(res.body.coverage.map((c: { domain: string }) => c.domain)).toEqual(['roostersbet.com', 'trybetcasino.io'])
  })

  it('0 hosts, 101 hosts, and one invalid host are 400 with no Google call', async () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => `h${i}.com`).join(',')
    for (const c of ['', ' , ', many(101), 'roostersbet.com,a.com/x', 'localhost']) {
      const res = await cov(c)
      expect(res.statusCode).toBe(400)
      expect(res.body).toEqual({ ok: false, error: 'coverage takes 1 to 100 valid host names' })
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('100 hosts is accepted', async () => {
    const res = await cov(Array.from({ length: 100 }, (_, i) => `h${i}.com`).join(','))
    expect(res.statusCode).toBe(200)
    expect(res.body.coverage).toHaveLength(100)
  })

  it('coverage wins when domain is also given', async () => {
    const res = await get({ coverage: 'roostersbet.com', domain: 'a.com/x', days: '30' })
    expect(res.statusCode).toBe(200)
    expect(res.body.coverage).toHaveLength(1)
  })

  it('uses the cached site list (second call makes no sites.list call)', async () => {
    await cov('roostersbet.com')
    expect(sitesCalls()).toBe(1)
    await cov('trybetcasino.io')
    expect(sitesCalls()).toBe(1)
  })

  it('409 not_connected / reconnect', async () => {
    fake.connection = null
    let res = await cov('roostersbet.com')
    expect([res.statusCode, res.body]).toEqual([409, { ok: false, code: 'not_connected' }])
    setConnection('broken')
    res = await cov('roostersbet.com')
    expect([res.statusCode, res.body]).toEqual([409, { ok: false, code: 'reconnect' }])
  })

  it('invalid_grant marks broken and answers 409 reconnect', async () => {
    tokenResponse = () => json({ error: 'invalid_grant' }, 400)
    const res = await cov('roostersbet.com')
    expect([res.statusCode, res.body]).toEqual([409, { ok: false, code: 'reconnect' }])
    expect(fake.connection?.status).toBe('broken')
  })

  it('502 when Google sites.list fails twice', async () => {
    fetchMock.mockImplementation(async (url: unknown, init?: RequestInit) =>
      (String(url).endsWith('/webmasters/v3/sites') ? json({}, 503) : google(url, init)))
    const res = await cov('roostersbet.com')
    expect([res.statusCode, res.body.error]).toEqual([502, 'Google Search Console did not answer. Try again in a minute.'])
    expect(sitesCalls()).toBe(2)
  })

  it("log line is '[gsc-feed] uksites coverage 2 sites'; no secret in body or log", async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await cov('roostersbet.com,trybetcasino.io', bearer(U))
    expect(log.mock.calls.filter((c) => String(c[0]) === '[gsc-feed] uksites coverage 2 sites')).toHaveLength(1)
    const all = JSON.stringify([log.mock.calls, err.mock.calls, res.body])
    expect(all).not.toContain(T)
    expect(all).not.toContain(U)
  })
})

describe('api/gsc-feed logs rejected and unauthorized calls', () => {
  it('logs unauthorized without the token, and rejected per mode without the raw values', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrong = 'w'.repeat(40)
    await get({ domain: 'trybetcasino.io', days: '28' }, bearer(wrong))
    await get({ domain: 'bad domain!', days: '28' }, bearer(T))
    await get({ domain: 'trybetcasino.io', days: '31337' }, bearer(T))
    await get({ coverage: 'not a host,SECRETQ' }, bearer(U))
    const lines = log.mock.calls.map((c) => String(c[0]))
    expect(lines.filter((l) => l === '[gsc-feed] unauthorized')).toHaveLength(1)
    expect(lines.filter((l) => l === '[gsc-feed] trybet rejected keywords')).toHaveLength(2)
    expect(lines.filter((l) => l === '[gsc-feed] uksites rejected coverage')).toHaveLength(1)
    const all = JSON.stringify([log.mock.calls, err.mock.calls])
    for (const v of [wrong, T, U, 'bad domain', '31337', 'SECRETQ', 'secretq']) expect(all).not.toContain(v)
  })
})
