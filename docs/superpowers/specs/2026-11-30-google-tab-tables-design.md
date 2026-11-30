# Google tab: tracked vs also ranking, sortable columns, Countries dropdown

Approved by the user on 2026-11-30. This is the short design for a small change.

## Why
The "Real keywords (Google)" tab showed every Google search for a site in one list, sorted
by impressions, with a wall of 100+ country buttons. The user wants it to work like the
Rankings (Ahrefs) tab. Our tracked keywords go on top, and the other searches the site
ranks for go underneath, like the Ahrefs tab's "Also ranking" rows. The columns sort, and
countries are picked from a dropdown.

## Design
- **Two tables.** The first is **Tracked in Ahrefs**: searches on this site's Ahrefs list
  for that country in the latest week, plus an **Ahrefs** column with that week's
  position. The second is **Also ranking on Google · not tracked**, with every other
  Google search.
  - Tracked keywords Google has no data for still appear, with dashes.
  - Records outside the brand's reported markets don't count as tracked.
- **Sorting.** Click a header to sort and click again to reverse. Impressions,
  highest first, is the default. One sort applies to both tables.
  - Rows with no value in the sorted column always go last.
  - Ahrefs "not on page 1" sorts after every number.
  - Ties go to impressions, then search, then country.
  - A new column starts with clicks and impressions highest first, and positions and
    text from the top.
- **Countries dropdown.** It replaces the buttons and looks like the Sites dropdown on
  the Rankings tab. It has a search box, "All countries", an "Our markets (…)" shortcut
  with the brand's countries, and a tick box per country with its name. The button
  shows "All countries", "Our markets", up to three codes, or "N countries".
- **Unchanged.** Search and "Page 1 only" apply to both tables. Only the second table
  pages with "Show more".

## Approaches
1. **Split the one table and keep the chips:** rejected, because the user asked for a
   dropdown.
2. **Two tables, shared sort, dropdown:** chosen.
3. **One table with a "tracked" marker column:** rejected, because the user asked for a
   separate table like the Ahrefs tab.

## Builder's calls
- "Tracked" is per site, not per brand. The tab shows one site, and its Ahrefs column
  is that site's position.
- The sort and the countries stay in component state, not in the URL, as the filters
  did before.
