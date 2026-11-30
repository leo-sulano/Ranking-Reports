# Google tab: our markets as a matrix

Approved by the user on 2026-11-30. It follows `2026-11-30-google-tab-tables-design.md`
(PR #41), and this layout replaces that PR's two lists.

## Why
The user wants the Google tab to read like the Rankings (Ahrefs) tab. Our markets
should be a matrix: one row per keyword and a column per country. Then one keyword's
performance across AU/CA/IT/NZ can be read in one row instead of four.

## Design
- **Our markets.** A matrix with one row per keyword and a column for each of the
  brand's markets (`brandCountries`), plus a total-impressions column.
  - Each cell is Google's average position with its impressions in brackets.
  - For tracked keywords, the cell also shows this site's Ahrefs position for the latest
    week underneath ("A 1", "A NR").
  - Tracked keywords come first: those on this site's Ahrefs list in any market, using
    the Ahrefs wording. They stay even when Google has no data.
  - A band "Also ranking on Google · not tracked" follows, with the other searches in the
    markets, paged with "Show more".
- **Matrix sort.** Total impressions, highest first, is the default. Clicking a country
  header sorts by that country's Google position, best first, and clicking "Keyword"
  sorts A to Z. Clicking the same header again reverses it. Empty values go last.
- **Other countries · not tracked.** This is PR #41's sortable list, for searches outside
  the markets, with the Countries dropdown. The dropdown has no "Our markets" shortcut
  here, since those countries are in the matrix.
- **Search and "Page 1 only"** apply to both parts. In the matrix, "Page 1 only" keeps a
  keyword that is on page 1 in at least one market.

## Approaches
1. **Keep PR #41's two lists:** rejected. The user asked for the Ahrefs-style matrix.
2. **One matrix for every country:** rejected. With 100+ countries it is mostly empty.
3. **Matrix for our markets plus a list for the rest:** chosen. It mirrors the Rankings
   tab, which also lists other countries under its matrix.

## Builder's calls
- Keywords match after `normalizeKeyword`. A row keeps the Ahrefs wording when tracked,
  and Google's wording otherwise.
- "Tracked" is per keyword for this site. A tracked keyword's row shows Google's figures
  in every market, including markets where it isn't tracked; there the cell just has no
  "A" line.
- The legend above the matrix explains the cell format and NR.
