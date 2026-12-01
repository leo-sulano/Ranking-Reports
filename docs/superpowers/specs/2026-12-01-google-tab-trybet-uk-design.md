# Real keywords (Google) on TryBet and UK-Sites, served by Ranking-Reports

The user chose the approach on 2026-12-01 ("B, go ahead"). This design covers four codebases:
- Ranking-Reports (RR);
- the shared package `@optinet-solutions-sandbx/dashboard-ui` (the kit);
- TryBet-Dashboard (TB);
- UKSites-Dashboard (UK).

Facts are from the 2026-12-01 read of all four.

## Why
Meny wants the three dashboards to look and work the same. Ramiel asked for the Real keywords
(Google) tab on TryBet and UK-Sites too. He has added RR's connected Google account
(innovationhub225) to every TryBet and "Saar" (UK-Sites) site in Search Console, and asked us to
report any site that is still not found. RR already has the tab, one working Google connection
with a 6-hour cache, and the matrix layout the user approved.

## Goals
- The same Real keywords tab on TB and UK as on RR:
  - one site at a time, with a 7/28/90-day period;
  - the "Our markets" matrix: Google's average position with impressions in brackets, tracked
    keywords first with this site's Ahrefs position as the "A" line, then "Also ranking";
  - the other countries as a sortable list with a Countries dropdown;
  - search and "Page 1 only".
- One Google connection for all three dashboards: RR's. No new sign-ins, tokens or Search
  Console tables in TB or UK.
- A coverage panel in TB and UK ("Search Console: N of M sites found", with the not-found ones
  named), which answers Ramiel.

## Non-goals
- No Connect/Disconnect in TB or UK. The connection is managed on RR's Users page.
- No Ahrefs fallback (Site Explorer) in TB or UK. They have no Site Explorer pull, and Ramiel has
  added all their sites. A site Search Console doesn't have says so.
- No Compare-with-Google switch on TB or UK, and no change to their Rankings views.
- RR does not move onto the kit. It is Vite, not Next, and keeps its own tab.

## Approaches
- **A. A Google connection per dashboard.** This means three copies of the server code, three
  connections to keep alive and two more sign-ins. Rejected.
- **B. RR serves Google data to TB and UK (chosen).** It reuses one connection and its cache. The
  cost: TB's and UK's Google tab depends on RR being up, and RR changes need Leo's merge.

## Design

### 1. RR: a server-to-server feed, `api/gsc-feed.ts` (one new function: 10 of Hobby's 12)
- **Auth.** `Authorization: Bearer <secret>`, compared in constant time against each entry of
  `GSC_FEED_SECRETS`. That is a comma list of `name:secret`, one per caller (`trybet:…`,
  `uksites:…`), so either can be revoked alone. Each secret is at least 32 characters.
  - An unset or empty list → 500 with the operator wording "GSC_FEED_SECRETS is not set".
  - No match → 401.
  - No user session is involved; the endpoint is not for browsers.
- **`GET ?domain=<host>&days=7|28|90`** returns the same payload as `api/gsc-keywords`:
  `{ ok, property, startDate, dataUpTo, truncated, rows }`.
  - It uses the same code path, extracted from `gsc-keywords.ts` into a shared function, and the
    same 6-hour `gsc_cache`.
  - The domain must be a syntactically valid lower-case hostname. It is NOT limited to RR's
    `DOMAIN_TO_BRAND`: any site the connected Google account has is allowed, and one it doesn't
    have answers `property: null`.
  - Error answers are the same as `gsc-keywords`: 409 `not_connected` / `reconnect`, and 500/502
    with operator wording.
- **`GET ?coverage=<host>,<host>,…`** (at most 100) returns `{ ok, coverage: [{ domain,
  properties: string[] }] }`, from the cached `sites.list` and RR's existing `matchProperties`
  rules (a root property, or the domain property wins).
- `maxDuration: 60`, as the other Google-calling endpoints have. Each call is logged without the
  secret, and names the caller.

### 2. The kit: new components, published as 0.6.0 (publishing needs the user's OK)
Props-only, under the kit's seam rule (react, react-dom, lucide-react and relative files only).
- **`./kit/rules`:** RR's `gscView` shaping, ported:
  - search rows, `buildMarketView`, `filterMatrix`, `sortMatrix`, `nextMatrixSort`, `filterView`,
    `sortView`, `nextSort`, `countriesOf`, `countryFilterLabel`, `compactCount`;
  - `normalizeKeyword`;
  - an ISO-2 → country-name helper.
  - The tracked-records input is generic: `{ site, keyword, country, ahrefs: number | 'NR' | null }`.
- **`./kit` components:**
  - `GoogleMarketMatrix`: RR's look, using kit.css `--mx-*` and `--band-date`;
  - `GoogleKeywordTable`: the sortable other-countries list;
  - `CountryFilter`;
  - `RealKeywordsView`: the whole tab body, laid out as RR's. It takes the loaded payload and
    tracked records, and calls back for site and period changes.
  - All copy is passed in where it differs per app, for example the not-ranking text.
- **Tests:** port RR's `gscView` tests and add kit render-free tests in the same style.
- RR keeps its own copy; there's no cross-repo import.

### 3. TB
- **`src/lib/gsc/feed.ts`** (`server-only`): calls RR's feed with `RR_GSC_FEED_URL` +
  `RR_GSC_FEED_SECRET`. Timeout 58 s (RR's worst case is 52 s), no retry (RR retries Google),
  and operator-worded errors that never contain the URL or the secret. Both vars go in
  `.env.local.example`, which a test enforces.
- **Route `GET /api/gsc/keywords?site=<siteId>&days=`:**
  - session-gated by the existing proxy, so any signed-in role can use it, as the Ranking page
    allows;
  - resolves the site id to its domain from `sites`, so users can't ask for arbitrary domains;
  - returns the feed payload. `maxDuration = 60`.
- **Ranking page:**
  - `?view=google` on `/ranking` swaps the board for `RealKeywordsView`;
  - a "Rankings (Ahrefs) / Real keywords (Google)" tab bar sits above, as on RR;
  - the site picker lists TB's 5 sites and seeds from `?site=`;
  - markets are the active `countries` (CA, NZ, IE, NO).
  - The page also selects `sites.domain`. Tracked records come from the rows the page already
    loads (latest week), and "NR" uses TB's `unrankedText`.
- **Coverage panel on `/users`** (admin only, server-rendered): `?coverage=` for every active site.
  A failure to reach RR shows a line, not a crash.

### 4. UK
- **Feed module and route:** the same as TB's, using `host(url)` for the domain. The site picker
  lists the brand's BP sites, the ones the Rankings page shows.
- **`?view=google` on `/[brand]/ranking`:** markets are `['GB']`, so the matrix has one market
  column. Non-GB searches go to the other-countries list.
  - The tracked "A" line is the latest week's UK-wide position. Cities are not shown: Google has
    no city split.
  - "NR" uses UK's `unrankedFor(week, 'United Kingdom')`.
- **Coverage panel on `/users`:** every active BP site of every brand.

### 5. Roll-out
1. Merge RR's feed (Leo merges). Set `GSC_FEED_SECRETS` in RR's Vercel and redeploy.
2. Publish kit 0.6.0 (on the user's OK).
3. TB and UK PRs: bump to `^0.6.0`, set `RR_GSC_FEED_URL` + `RR_GSC_FEED_SECRET` in each
   Vercel project, and merge on the user's OK.
4. Check each coverage panel and report any not-found site to Ramiel.

## Errors and edge cases
- **RR unreachable or timing out:** the tab says "Google data is unavailable right now (Ranking
  Reports didn't answer). Try again in a minute." The rest of the page is unaffected.
- **409 not_connected / reconnect:** the tab says the Google connection is managed in Ranking
  Reports and needs an admin there. It shows no Connect button.
- **A site Search Console doesn't have:** "<site> isn't in the connected Search Console account."
- **A misconfigured secret (401 from RR):** an operator-worded 500 that names the env var, never
  its value.

## Left to the builder
File and component names inside each repo; test helpers; how each app's tab bar is styled within
its existing header (it should match RR's labels); paging sizes (RR's 200).

## Builder check (2026-12-01)
A fresh reader planned from this document and reported "nothing important left". Its
builder's calls:
- **The "A" value of a tracked keyword:** a stored not-ranking row is `'NR'`; no row for that
  site and country means not checked, so `null`.
- **Site ids are opaque strings in the kit:** TB uses uuids, UK uses bigints.

## Calls made for the user (listed for review)
- **One site at a time on TB and UK, as on RR.** UK's matrix has a single GB column.
- **Visibility:** the tab is for every signed-in role, as the Ranking pages are and as RR's tab is.
- **No Ahrefs fallback on TB or UK:** there's no Site Explorer pull there.
- **Secrets:** one per caller (`trybet`, `uksites`) in `GSC_FEED_SECRETS`.
- **Which domains:** the feed allows any domain the Google account has. Each app limits users to
  its own sites by resolving site ids server-side.
- **UK's "A" line** is the UK-wide position.
- **Coverage panels** go on the admin Users pages.
- **The kit gets the tab as shared components (0.6.0).** RR keeps its own copy.
