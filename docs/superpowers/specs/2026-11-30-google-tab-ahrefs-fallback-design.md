# Google tab: Ahrefs data for sites Search Console doesn't have

Approved by the user on 2026-11-30. This is the short design for a small change.

## Why
Ramiel confirmed that the 9 sites Search Console doesn't find are the brands' official sites
(lucky7even.com, rooster.bet, …). They belong to Rooster Partners, so they can't be added. For
those sites he asked the Real keywords tab to show Ahrefs results instead (Site Explorer's
keywords and the Rank Tracker's positions), labelled "source: Ahrefs".

## Design
- **When.** Search Console's answer for the chosen site says it isn't in the account
  (`property: null`). Today that means the 9 official sites, but any site it doesn't have
  falls back the same way instead of showing an empty page.
- **Data.** Nothing new is fetched from Ahrefs:
  - **Site Explorer:** this site's keywords from the latest complete monthly pull
    (`useDiscovery`; up to 200 per site, every country).
  - **Rank Tracker:** this site's tracked keywords and positions from the latest week.
- **Same layout as the Google view**, with the same matrix, sorting, filters and
  other-countries list:
  - **Each cell** is Site Explorer's position (a whole number) with the monthly search volume
    in brackets where Google shows impressions. No brackets are shown when Ahrefs has no
    volume.
  - **The "A" line** under a tracked keyword is the Rank Tracker's weekly position.
  - **The total column** is "Search volume".
  - **The other-countries list** shows search, country, position and search volume, with no
    clicks column.
- **Labels.** The band reads "Site Explorer · <date>" with a "Source: Ahrefs" tag. The header
  shows "Source: Ahrefs · Site Explorer as of … · Rank Tracker week of …" in place of the
  period picker; Ahrefs data is monthly and weekly, so there is no period. A line above the
  matrix says Search Console doesn't have the site.
- **Unknown figures** (no clicks, a missing volume) stay unknown and sort last. They are never
  counted as zero.

## Approaches
1. **A separate "Ahrefs" page for official sites:** rejected. Ramiel asked for it in the
   Real keywords tab.
2. **The same tab and matrix, fed by Ahrefs rows:** chosen. It's one layout, and it reuses the
   data already loaded.

## Builder's calls
- The fallback is keyed on Search Console not having the site, not on a hard-coded list of
  main domains.
- The search-row type is generalised to take unknown clicks and impressions. Google rows
  are unchanged.
