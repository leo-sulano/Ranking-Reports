// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { parseFeedSecrets, matchFeedCaller } from './feedAuth.js'

const spy = vi.hoisted(() => ({ calls: 0 }))
vi.mock('node:crypto', async (orig) => {
  const real = await orig<typeof import('node:crypto')>()
  return { ...real, timingSafeEqual: (a: never, b: never) => { spy.calls++; return real.timingSafeEqual(a, b) } }
})

const T = 't'.repeat(40)
const U = 'u'.repeat(40)

describe('parseFeedSecrets', () => {
  it.each([undefined, '', '  ', 'trybet', 'trybet:short', `:${T}`, `trybet:${T},bad`, `trybet:${T},uksites:short`, `trybet:${T},`])(
    'returns null for %j', (raw) => { expect(parseFeedSecrets(raw)).toBeNull() })
  it('parses a list, trims, and keeps a secret containing a colon', () => {
    expect(parseFeedSecrets(` trybet : ${T} , uksites:${U}:x `)).toEqual([
      { name: 'trybet', secret: T }, { name: 'uksites', secret: `${U}:x` }])
  })
  it('rejects duplicate names', () => { expect(parseFeedSecrets(`a:${T},a:${U}`)).toBeNull() })
})

describe('matchFeedCaller', () => {
  const callers = [{ name: 'trybet', secret: T }, { name: 'uksites', secret: U }]
  it('returns the name for the right secret', () => {
    expect(matchFeedCaller(callers, `Bearer ${T}`)).toBe('trybet')
    expect(matchFeedCaller(callers, `Bearer ${U}`)).toBe('uksites')
  })
  it.each([
    ['wrong', 'Bearer ' + 'x'.repeat(40)], ['missing', undefined], ['Basic', 'Basic x'], ['empty token', 'Bearer '],
    ['prefix', `Bearer ${T.slice(0, 39)}`], ['suffix', `Bearer ${T}x`],
  ])('returns null for %s', (_n, h) => { expect(matchFeedCaller(callers, h)).toBeNull() })
  it('checks every caller even when the first matches', () => {
    spy.calls = 0
    expect(matchFeedCaller(callers, `Bearer ${T}`)).toBe('trybet')
    expect(spy.calls).toBe(2)
  })
})
