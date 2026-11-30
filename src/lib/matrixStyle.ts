// The colours of the BP Sites matrices, shared by the Rankings tab (BPSites.tsx) and the Google
// tab's markets matrix so the two look the same.
//
// Cell colors are the Sheets "light * 3" tier the user specified; headers use the matching
// "light * 1" tier so the same hue reads bolder on the header.
import type { Brand } from '../types'

export const MAIN_HEADER_BG = 'var(--mx-col-purple-h)'   // light purple 2 (softer)
export const MAIN_CELL_BG   = 'var(--mx-col-purple-c)'   // light purple 3 — country position cells

export const BP_PALETTE: Array<{ headerBg: string; cellBg: string }> = [
  { headerBg: 'var(--mx-col-grey-h)', cellBg: 'var(--mx-col-grey-c)' }, // BP #1 — light grey 2 / 3
  { headerBg: 'var(--mx-col-yellow-h)', cellBg: 'var(--mx-col-yellow-c)' }, // BP #2 — light yellow 2 / 3
  { headerBg: 'var(--mx-col-green-h)', cellBg: 'var(--mx-col-green-c)' }, // BP #3 — light green 2 / 3
  { headerBg: 'var(--mx-col-magenta-h)', cellBg: 'var(--mx-col-magenta-c)' }, // BP #4 — light magenta 2 / 3
]

export const DATE_BAND_BG  = 'var(--band-date)'
export const DATE_BAND_FG  = '#FFFFFF'
export const HEADER_FG     = 'var(--mx-ink)'   // black reads better on the softer pastel headers
export const TABLE_BORDER  = 'var(--mx-border)'
export const STICKY_KW_BG  = 'var(--mx-bg)'

/**
 * A site's header and cell colours, as in the Rankings matrix: purple for the main site, then
 * the BP palette by the site's place in the brand's list (main site left out), so a site keeps
 * its colour whichever sites are shown.
 */
export function siteColors(brand: Brand, domain: string): { isMain: boolean; headerBg: string; cellBg: string } {
  const d = domain.toLowerCase()
  const main = brand.mainDomain.toLowerCase()
  if (d === main) return { isMain: true, headerBg: MAIN_HEADER_BG, cellBg: MAIN_CELL_BG }
  const idx = brand.domains.filter((x) => x.toLowerCase() !== main).findIndex((x) => x.toLowerCase() === d)
  return { isMain: false, ...BP_PALETTE[(idx >= 0 ? idx : 0) % BP_PALETTE.length] }
}
