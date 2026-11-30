import { describe, it, expect } from 'vitest'
import { BP_PALETTE, MAIN_CELL_BG, MAIN_HEADER_BG, siteColors } from './matrixStyle'
import { BRAND_BY_SLUG } from './brands'

describe('siteColors', () => {
  const roosterbet = BRAND_BY_SLUG['roosterbet']

  it('gives the main site the purple main-site colours', () => {
    expect(siteColors(roosterbet, 'rooster.bet')).toEqual({ isMain: true, headerBg: MAIN_HEADER_BG, cellBg: MAIN_CELL_BG })
  })

  it('gives each BP site the colours it has in the Rankings matrix (BP1 grey, BP2 yellow for RoosterBet)', () => {
    expect(siteColors(roosterbet, 'roosters.bet')).toEqual({ isMain: false, ...BP_PALETTE[0] })
    expect(siteColors(roosterbet, 'ROOSTERSBET.COM')).toEqual({ isMain: false, ...BP_PALETTE[1] })
  })

  it('falls back to the first BP colours for a domain the brand does not list', () => {
    expect(siteColors(roosterbet, 'unknown.example')).toEqual({ isMain: false, ...BP_PALETTE[0] })
  })
})
