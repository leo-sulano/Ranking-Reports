# Real keywords (Google) on TryBet and UK-Sites Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (one fresh subagent per task) or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax. Every task is test-first: write the failing test, run it and see it FAIL, implement, run and see it PASS, commit.

**Goal:** TryBet (TB) and UK-Sites (UK) get the same "Real keywords (Google)" tab Ranking-Reports (RR) already has, fed by RR's one Google connection, plus an admin coverage panel ("Search Console: N of M sites found") in each.

**Architecture:** RR gets one new server-to-server endpoint `api/gsc-feed.ts` (shared-secret bearer, reuses the `gsc-keywords` code path and `gsc_cache`). The shared kit `@optinet-solutions-sandbx/dashboard-ui` gets 0.6.0 with the tab as props-only components plus the pure shaping rules ported from RR. TB and UK each add a server-only feed client, a session-gated route that resolves site ids to domains server-side, a `?view=google` branch on the Ranking page, and a coverage panel on `/users`. The browser only ever calls its own app's origin.

**Tech Stack:** RR: Vite SPA + Vercel functions (`api/`), vitest node. Kit: tsup, vitest + jsdom + Testing Library. TB: Next 16.4 (React Compiler ON), vitest + jsdom. UK: Next 16.3 (no React Compiler), vitest.

**Spec:** `C:\Users\user\AI Projects\Ranking-Reports\docs\superpowers\specs\2026-12-01-google-tab-trybet-uk-design.md` (the authority; where this plan and the spec disagree, the spec wins and the executor records a ruling).

**Planning rulings (controller, 2026-12-01).** All accepted as written in the tasks below:
- the kit chrome uses the vars FilterBar already uses, not RR-only `--text-2`/`--surface-2`;
- `siteMatrixColors` and `readDays` are added to the kit rules;
- the TB page branches on `?view=google` on the server;
- UK's Google view loads UK-wide history only;
- the apps set `^0.6.0` by hand and install the tarball with `--no-save` (the lock is updated at release);
- UK gets `siteDomain`;
- the TB route answers state-shaped JSON at HTTP 200.

**P-1:** both apps keep the Google view's site in `?gsite=` and never write the board's `?site=`, as on RR.

---

## Global Constraints

**Workspaces (each part in its own git worktree; the user's checkouts stay untouched).** Run each command from the directory named in the task, with absolute paths.

| Part | Directory | Branch | Setup |
|---|---|---|---|
| R (RR feed) | `C:\Users\user\AI Projects\Ranking-Reports` (main checkout) | `feat/gsc-feed` (exists, holds the spec commit) | none. Already has deps. |
| K (kit) | `C:\Users\user\AI Projects\dashboard-ui-google` | `feat/google-tab` | `git -C "C:\Users\user\AI Projects\dashboard-ui" fetch -q origin && git -C "C:\Users\user\AI Projects\dashboard-ui" worktree add "C:\Users\user\AI Projects\dashboard-ui-google" -b feat/google-tab origin/master`, then `npm ci` |
| T (TB) | `C:\Users\user\AI Projects\TryBet-Dashboard-google` | `feat/real-keywords-google` | `git -C "C:\Users\user\AI Projects\TryBet-Dashboard" fetch -q origin && git -C ... worktree add "C:\Users\user\AI Projects\TryBet-Dashboard-google" -b feat/real-keywords-google origin/main` |
| U (UK) | `C:\Users\user\AI Projects\UKSites-Dashboard-google` | `feat/real-keywords-google` | same pattern from the repo `C:\Users\user\AI Projects\UKSites-Dashboard-parity`, base `origin/master` |

- Install deps in the apps with `NODE_AUTH_TOKEN="$(cat ~/.npm-packages-token)" npm ci` (private registry). Never print the token. In Git Bash set `export MSYS_NO_PATHCONV=1` before `git show origin/master:<path>`.
- **Execution ends with local branches verified.** Do NOT publish the kit, push, open PRs or merge. Those are the release checklist in Part V and happen only on the user's explicit OK.
- **Local kit during development.** After Task K4, in the kit worktree `npm run build && npm pack` produces `optinet-solutions-sandbx-dashboard-ui-0.6.0.tgz`. Each app sets `"@optinet-solutions-sandbx/dashboard-ui": "^0.6.0"` in `package.json` by hand (Task T/U setup) and installs the tarball with `npm install --no-save "<abs path to the tgz>"`, so `package.json` and the lock file never carry a file path. A later `npm ci`/`npm install` wipes a `--no-save` install: reinstall the tarball the same way. The lock file keeps the old kit version until release; never stage lock changes in Parts T and U. The release step (Part V) installs `^0.6.0` from the registry after publish.
- **RR rules:** Vercel reads only a LITERAL `export const config = { maxDuration: 60 }` per endpoint file; relative server imports end in `.js` (`from './_lib/gsc.js'`); `api/_tests/` and `api/_lib/` are never deployed; Hobby caps a deployment at 12 functions (RR has 9, this adds 1 = 10). Never stage `supabase/.temp/cli-latest` (it shows as modified; leave it). `docs/integrations/` is gitignored: its files are tracked, so edit normally but stage with `git add -f docs/integrations/gsc.md` and run it as its own command (a plain `git add` of that folder prints an advisory and exits 1, so never chain `&&` after it).
- **TB rules:** never touch or stage `references/Trybet.xlsx`. The server proxy `src/proxy.ts` session-gates every non-`PUBLIC_PATHS` path: do NOT add `/api/gsc` to `PUBLIC_PATHS`. `scripts/lib/env-example.test.ts` fails if code reads an env var not listed in `.env.local.example`. React Compiler is on: no mutation of props/state during render; effects that fetch set state only in promise callbacks (see Review Focus 4).
- **UK rules:** read-only reference clone is `UKSites-Dashboard-parity`; all edits happen in the new worktree. No React Compiler. New `/api/*` routes are session-gated by default: do NOT add to `CRON_ROUTES` in `src/proxy.ts`. UK tests live in `__tests__/` folders next to the code; `server-only` is aliased to `test/empty.ts` in `vitest.config.mts`. UK has no env-example test, but `.env.example` still gets both vars.
- **No secrets printed, no network in tests.** Tests inject `fetch`; the feed secret and RR URL never appear in a response body, log line or error message.
- **Commits:** one per task, exact `git add` paths as given (never `git add .`/`-A`). Messages in conventional style as given.

**Gates (run from each repo's directory):**
- RR: `npm test` + `npm run build` + `npx vercel build` (Task R3 only; expect exactly 10 functions listed).
- Kit: `npm run typecheck && npm test && npm run build && npm run smoke`.
- TB: `npx tsc --noEmit`, `npx eslint .`, `npx vitest run`, and the build `node -e "process.loadEnvFile('../TryBet-Dashboard/.env.local'); require('child_process').spawnSync(process.execPath,['node_modules/next/dist/bin/next','build'],{stdio:'inherit',env:process.env})"`. Three known baseline failures `scripts/import/extract-{misc,rankings,reference}.test.ts` happen only when `references/Trybet.xlsx` exists; a worktree has no such file, so expect none. Full-suite timeouts under load are known flakes: rerun the failing files alone before concluding anything.
- UK: `npx tsc --noEmit`, `npx eslint .`, `npx vitest run --exclude "**/*.localdb.test.ts"`, build `npx next build --webpack`. UK's build needs the Supabase public env: use the same pattern with `process.loadEnvFile('../UKSites-Dashboard/.env.local')` if the build complains about missing env (check first with a plain `npx next build --webpack`).

## Review Focus (the five likeliest untested failure modes)

1. **Secret handling in RR and the apps.** The feed compares every configured secret even after a match is found (no early return that leaks which entry matched), uses `timingSafeEqual` only on equal-length buffers, and no log line, error body or thrown message contains the bearer, `GSC_FEED_SECRETS` or (in the apps) `RR_GSC_FEED_URL`/`RR_GSC_FEED_SECRET`. A malformed list (entry without `:`, short secret) must fail closed with the 500, not skip the bad entry.
2. **Extraction regressions in `gsc-keywords`.** Moving the body into `loadGscKeywords` must not change status codes, cache keying (`domain`, `days`), the "not cached when property is null" rule, the cache-write-failure tolerance or the `markIfRejected` call. The existing `api/_tests/gsc-keywords.test.ts` must pass unmodified.
3. **Tracked-vs-Google join in the kit.** Keywords match after `normalizeKeyword` (NFC, trim, lower-case, collapsed spaces); "A" is `'NR'` only for a stored not-ranking row and `null` (no line) for no record; records for other sites or non-reported markets must not leak into a row; Google `country` is ISO-2 and must equal the app's market codes exactly (TB `CA,NZ,IE,NO`; UK `GB`).
4. **Stale answer under a new site or period.** The panel must never show site A's payload under site B for a frame (RR keys the answer by `site|days`) and must abort the previous request. Under TB's React Compiler and its lint rules, do not call `setState` synchronously inside the effect; derive "loading" from the key mismatch.
5. **Wrong-scope access in the routes.** The route must not accept a free `domain` parameter; it resolves the site id server-side. UK additionally checks that the site belongs to the brand, is BP and active. An RR 401 (bad `RR_GSC_FEED_SECRET`) must surface as an operator-worded error naming the env var, not as "unavailable" and not as a leak. A site Search Console doesn't have is a normal `ready` state with `property: null`, not an error.

---

# PART R: RR feed (directory: `C:\Users\user\AI Projects\Ranking-Reports`, branch `feat/gsc-feed`)

Before starting: `git status -sb` (expect only ` M supabase/.temp/cli-latest`, which stays unstaged) and `npm test` green as a baseline.

### Task R1: Extract `loadGscKeywords` from `api/gsc-keywords.ts`

**Files:**
- Create: `api/_lib/gscKeywords.ts`, `api/_lib/gscKeywords.test.ts`
- Modify: `api/gsc-keywords.ts`
- Test (must stay green, unmodified): `api/_tests/gsc-keywords.test.ts`, `api/_tests/gsc-maxduration.test.ts`

**Interfaces:**
- Consumes: `readCache`/`writeCache` (`gscStore.js`), `googleAccess`, `cachedSites`, `withRetry`, `markIfRejected`, `gscFailure`, `KEYWORDS_TTL_MS`, `NOT_CONNECTED_BODY`, `RECONNECT_BODY` (`gscHandler.js`), `matchProperties`, `latestDataDate`, `queryRows`, `mergeRows`, `capMerged`, `ROW_LIMIT`, `GscReconnectError`, type `GscRow` (`gsc.js`), type `AdminClient` (`snapshotStore.js`).
- Produces (all exported from `api/_lib/gscKeywords.ts`):
  - `export type KeywordsPayload = { ok: true; property: string | null; startDate?: string | null; dataUpTo?: string | null; truncated?: boolean; rows?: GscRow[] }`
  - `export type KeywordsResult = { status: number; body: KeywordsPayload | typeof NOT_CONNECTED_BODY | typeof RECONNECT_BODY | { ok: false; error: string } }`
  - `export const HOSTNAME_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/`
  - `export const isDays = (n: number): n is 7 | 28 | 90`
  - `export async function loadGscKeywords(db: AdminClient, domain: string, days: 7 | 28 | 90, now: Date, logTag?: string): Promise<KeywordsResult>`: never throws; everything the old handler's `try` did (cache read, Google fetch with retry, 409 mapping, cache write that tolerates failure, `GscReconnectError` handling, `gscFailure`, else 500 with the error message). `logTag` (default `'gsc-keywords'`) only names the cache-write failure log line.

- [ ] **Step 1: Failing test** `api/_lib/gscKeywords.test.ts` (node env; reuse `vi.mock('@supabase/supabase-js', ...supabaseMock)`, `GOOD_ENV`, `fake`, `setConnection`, `json` from `gscTestKit.js`, fake timers on `Date` and a stubbed `fetch` exactly as `api/_tests/gsc-keywords.test.ts` does; build `db` with `createAdminClient(process.env)` from `snapshotStore.js`). Tests:
  - `HOSTNAME_RE accepts roostersbet.com, a-b.co.uk, xn--bcher-kva.example and rejects Example.com, a_b.com, localhost, -a.com, a..com, https://a.com, a.com/x, a.com:80, 1.2.3.4, a 64-char label, a 254-char host`.
  - `isDays is true for 7, 28, 90 only`.
  - `loadGscKeywords returns {status:200, body} with the payload for a domain property (same body as the endpoint test: property 'sc-domain:roostersbet.com', startDate/dataUpTo, rows with country 'AU')`.
  - `serves a fresh cache hit with no Google call`.
  - `returns 409 not_connected / 409 reconnect (broken, no Google call)`.
  - `answers {status:200, body:{ok:true, property:null}} and does not cache it for a domain Google doesn't have` (assert `fake.cache` has no row) and works for a domain NOT in DOMAIN_TO_BRAND (e.g. `trybetcasino.io`).
  - `a failed cache write still returns 200` (`fake.failCacheWrite = true`).
  - `invalid_grant at token refresh -> 409 reconnect and fake.connection.status === 'broken'`.
  - `Google 503 twice -> {status:502, body:{ok:false,error:<NO_ANSWER wording>}}`.
- [ ] **Step 2:** `npx vitest run api/_lib/gscKeywords.test.ts` -> FAIL (module missing).
- [ ] **Step 3: Implement.** Move the old handler body (lines 45-98 of `api/gsc-keywords.ts`) into `loadGscKeywords`, replacing each `res.status(n).json(x)` with `return { status: n, body: x }`. Keep the `DAY`/`ymd` helpers in the new file. Then rewrite `api/gsc-keywords.ts` to: keep the literal `export const config = { maxDuration: 60 }` and its comment, `guardMethod`, `gate`, the `DOMAIN_TO_BRAND` and days validation (unchanged messages/codes), then `const r = await loadGscKeywords(g.db, domain, days, new Date()); return res.status(r.status).json(r.body)`. Remove now-unused imports.
- [ ] **Step 4:** `npx vitest run api/_lib/gscKeywords.test.ts api/_tests/gsc-keywords.test.ts api/_tests/gsc-maxduration.test.ts` -> PASS, then `npm test` -> PASS.
- [ ] **Step 5: Commit**
  `git add api/_lib/gscKeywords.ts api/_lib/gscKeywords.test.ts api/gsc-keywords.ts` then
  `git commit -m "refactor(gsc): extract loadGscKeywords so a second endpoint can share the Google path and cache"`

### Task R2: `api/gsc-feed.ts` auth and the keywords mode

**Files:**
- Create: `api/_lib/feedAuth.ts`, `api/_lib/feedAuth.test.ts`, `api/gsc-feed.ts`, `api/_tests/gsc-feed.test.ts`

**Interfaces:**
- Produces in `feedAuth.ts`:
  - `export type FeedCaller = { name: string; secret: string }`
  - `export function parseFeedSecrets(raw: string | undefined): FeedCaller[] | null` (comma list of `name:secret`; split each entry at the FIRST `:`; trim; `null` when unset/empty/whitespace, when any entry has no name, no `:`, or a secret shorter than 32 characters, or a duplicate name).
  - `export function matchFeedCaller(callers: FeedCaller[], authorization: string | undefined): string | null` (expects `Bearer <token>`; compares the token with EVERY caller's secret using `timingSafeEqual` on equal-length buffers, no early return; returns the matched `name`).
- Produces in `gsc-feed.ts`: `export const config = { maxDuration: 60 }` (literal), default handler. Error bodies exactly: unset/malformed -> 500 `{ ok:false, error:'GSC_FEED_SECRETS is not set or malformed. See docs/integrations/gsc.md.' }`; no/wrong bearer -> 401 `{ ok:false, error:'Unauthorized' }`; non-GET -> 405 via `guardMethod` (sets `Allow: GET`). Order: method, then secrets configured (500), then bearer (401), then query.
- Mode 1 `?domain=<host>&days=7|28|90`: `domain` trimmed and lower-cased, must match `HOSTNAME_RE` (400 `{ ok:false, error:'Invalid domain' }`), days via `isDays` (400 `{ ok:false, error:'days must be 7, 28 or 90' }`); db from `createAdminClient(process.env)` (a throw -> 500 with its message); then `loadGscKeywords(db, domain, days, new Date(), 'gsc-feed')` and answer `r.status`/`r.body`. Logs one line `[gsc-feed] <caller> keywords <domain>`.
- Consumes: R1's exports; `guardMethod`, `createAdminClient`.

- [ ] **Step 1: Failing tests.**
  `feedAuth.test.ts`: `parseFeedSecrets returns null for undefined, '', '  ', 'trybet', 'trybet:short', ':<32 chars>', and for a list where one entry is bad`; `parses 'trybet:<32>,uksites:<32>' (spaces trimmed) and keeps a secret containing ':'`; `rejects duplicate names`; `matchFeedCaller returns the name for the right secret, null for wrong, missing header, 'Basic x', empty token, a prefix of a secret, a secret plus a suffix`; `checks every caller (spy on crypto.timingSafeEqual via vi.mock of node:crypto wrapper or count calls: called once per caller even when the first matches)`.
  `api/_tests/gsc-feed.test.ts` (copy the harness of `gsc-keywords.test.ts`: supabase mock, `GOOD_ENV` plus `GSC_FEED_SECRETS` = `trybet:${'t'.repeat(40)},uksites:${'u'.repeat(40)}`, no Supabase session header, requests carry `authorization: Bearer <secret>`): 
  - `exports maxDuration 60 as a literal in its source` (read the file text, regex `/export const config = \{ maxDuration: 60 \}/`).
  - `405 with Allow: GET for POST`.
  - `500 with the exact operator wording when GSC_FEED_SECRETS is unset, empty and malformed; no Google call`.
  - `401 for no header, wrong secret, a Supabase user JWT as bearer; body {ok:false,error:'Unauthorized'}; no Google call, no db call`.
  - `400 for domain missing, 'Example.com' is accepted (lower-cased) but 'a.com/x', 'localhost', '' are 400; days 30 / '' are 400; no Google call`.
  - `200 payload equals the gsc-keywords payload for the same Google stub (property, startDate, dataUpTo, truncated, rows)` for `roostersbet.com` AND for `trybetcasino.io` (not a DOMAIN_TO_BRAND key).
  - `property:null for a domain Google doesn't have`.
  - `409 not_connected and 409 reconnect pass through with {ok:false, code}`.
  - `shares gsc_cache with gsc-keywords: a feed call writes the cache row ({domain, days}) and a second call makes no Google call`.
  - `502/500 operator errors pass through`.
  - `logs one '[gsc-feed] trybet keywords trybetcasino.io' line (spy console.log) and the logged output contains neither secret`.
  - `no response body or log contains either secret`.
- [ ] **Step 2:** `npx vitest run api/_lib/feedAuth.test.ts api/_tests/gsc-feed.test.ts` -> FAIL.
- [ ] **Step 3: Implement** per the interfaces. Parse `process.env.GSC_FEED_SECRETS` on every request (no module-level caching: tests change env).
- [ ] **Step 4:** same command -> PASS; `npm test` -> PASS.
- [ ] **Step 5: Commit**
  `git add api/_lib/feedAuth.ts api/_lib/feedAuth.test.ts api/gsc-feed.ts api/_tests/gsc-feed.test.ts` then
  `git commit -m "feat(gsc): gsc-feed endpoint, bearer-secret auth per caller, keywords mode"`

### Task R3: Coverage mode, docs, env, CLAUDE.md, function count

**Files:**
- Modify: `api/gsc-feed.ts`, `api/_tests/gsc-feed.test.ts`, `api/_tests/gsc-maxduration.test.ts` (add `gsc-feed` to its `mods` map), `.env.example`, `CLAUDE.md`, `docs/integrations/gsc.md`

**Interfaces:**
- Mode 2 `?coverage=<host>,<host>`: split on `,`, trim, lower-case, drop empty entries, de-duplicate keeping first-seen order; 1..100 entries each matching `HOSTNAME_RE`, else 400 `{ ok:false, error:'coverage takes 1 to 100 valid host names' }`. If both `coverage` and `domain` are given, `coverage` wins. Answer `{ ok:true, coverage: [{ domain, properties: string[] }] }` using `withRetry(googleAccess -> cachedSites)` and `matchProperties(domain, sites)`; `not_connected`/`broken` -> 409 `NOT_CONNECTED_BODY`/`RECONNECT_BODY`; `GscReconnectError` -> `markIfRejected` + 409 reconnect; `gscFailure` -> its status/error; else 500. Header `Cache-Control: no-store`. Logs `[gsc-feed] <caller> coverage <n> sites`.

- [ ] **Step 1: Failing tests** (append to `gsc-feed.test.ts`): `coverage answers properties per domain in request order (root property, or the domain property wins: reuse the matchProperties fixtures from gsc.test.ts)`; `a domain with no property gets properties: []`; `duplicates and case are normalised`; `0 hosts, 101 hosts, and one invalid host are 400 with no Google call`; `100 hosts is accepted`; `uses the cached site list (second call makes no sites.list call)`; `409 not_connected / reconnect`; `invalid_grant marks broken and answers 409 reconnect`; `502 when Google sites.list fails twice`; `log line is '[gsc-feed] uksites coverage 2 sites'`; `no secret in body or log`. In `gsc-maxduration.test.ts` add `import * as feed from '../gsc-feed.js'` and the map entry (this fails until the file exports the literal, which R2 already did, so it passes once the map is edited: edit first and run to see the new row execute).
- [ ] **Step 2:** `npx vitest run api/_tests/gsc-feed.test.ts` -> FAIL (coverage not handled).
- [ ] **Step 3: Implement** the mode. Then docs/config:
  - `.env.example`: read the file first; append under the GSC block a commented entry `# Feed for TryBet and UK-Sites (api/gsc-feed.ts). Comma list of name:secret, one per caller (trybet, uksites); each secret at least 32 characters. Generate each with: node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))". Server-only: never add a VITE_ prefix.` then `GSC_FEED_SECRETS=` (placeholder only, no value).
  - `CLAUDE.md`: add a Key Files row for `api/gsc-feed.ts` (bearer feed for TB and UK-Sites; keywords and coverage modes; `api/_lib/feedAuth.ts`, `api/_lib/gscKeywords.ts`), and amend the `api/gsc-*.ts` row to say `gsc-feed` authenticates by `GSC_FEED_SECRETS`, not a session.
  - `docs/integrations/gsc.md`: add `GSC_FEED_SECRETS` to the env table; add a row to the Endpoints table; add a section **"Feed for TryBet and UK-Sites"** covering: the two modes with example `curl` using `$SECRET` placeholders, the error table (500 not set/malformed, 401, 400, 409 codes), one secret per caller so either is revoked alone (remove the entry and redeploy), that any hostname the connected account has is allowed (the apps limit users by resolving site ids themselves), the 6 h `gsc_cache` shared with `gsc-keywords`, and that the connection is still managed on RR's Users page.
- [ ] **Step 4:** `npx vitest run api/_tests` then `npm test` -> PASS. `npm run build` -> PASS. `npx vercel build` (the CLI is authed to a sandbox account only; if it demands login or project linking, run it as in `memory/vercel-api-esm-gotcha.md`: it must build locally without deploying) and confirm the function list has exactly 10 entries and includes `api/gsc-feed`. If it cannot run, say so and do not claim the count.
- [ ] **Step 5: Commit**
  `git add api/gsc-feed.ts api/_tests/gsc-feed.test.ts api/_tests/gsc-maxduration.test.ts .env.example CLAUDE.md`
  `git add -f docs/integrations/gsc.md` (own command)
  `git commit -m "feat(gsc): feed coverage mode, docs, env and CLAUDE.md for the TryBet/UK-Sites feed"`

---

# PART K: kit 0.6.0 (directory: `C:\Users\user\AI Projects\dashboard-ui-google`, branch `feat/google-tab`)

Create the worktree and `npm ci` (Global Constraints). Baseline: `npm run typecheck && npm test` green. Kit conventions: double-quoted TS, `"use client"` only in `src/kit/index.ts` barrel, pure rules under `src/kit/rules/` exported through `src/kit/rules/index.ts` (`export * from "./google";`), components in `src/kit/*.tsx` with sibling `*.test.tsx`, re-exported from `src/kit/index.ts`. Kit files import only `react`, `react-dom`, `lucide-react` and relative files (`src/kit/kit-seam.guard.test.ts`). Colours come from the existing `kit.css` vars; the totals vars (`--mx-totals-header-bg`, `--mx-totals-cell-bg`), `--mx-muted`, `--mx-ink`, `--mx-dash`, `--mx-bg`, `--mx-border` and `--band-date` already exist in `src/kit/kit.css`, so kit.css needs NO change. Non-matrix chrome uses the same vars `FilterBar.tsx` uses (`--ink`, `--border`, `--border-strong`, `--surface`, `--surface-3`, `--muted`, `--btn-ink`); do not use RR-only vars (`--text-2`, `--surface-2`).

### Task K1: Rules, part 1: types, normalization, market view

**Files:** Create `src/kit/rules/google.ts`, `src/kit/rules/google.test.ts`; Modify `src/kit/rules/index.ts`.

**Interfaces (produces, all exported from `google.ts`):**
- `type SearchRow = { query: string; country: string; position: number; clicks: number | null; impressions: number | null }`; `type ViewRow = SearchRow`
- `type TrackedRecord = { site: string; keyword: string; country: string; ahrefs: number | 'NR' | null }` (already limited by the app to reported markets)
- `type MatrixCell = { position: number | null; clicks: number | null; impressions: number | null; ahrefs: number | 'NR' | null }`; `type MatrixRow = { query: string; tracked: boolean; cells: Record<string, MatrixCell>; impressions: number | null }`
- `normalizeKeyword(keyword: string): string` (`normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ')`)
- `compactCount(n: number): string` (`n < 1000 ? String(n) : Intl.NumberFormat('en',{notation:'compact',maximumSignificantDigits:2}).format(n)`)
- `countryName(code: string): string` (`Intl.DisplayNames(['en'],{type:'region'})`, memoised, falls back to the code on any throw or `undefined`)
- `buildMarketView(rows: readonly SearchRow[], records: readonly TrackedRecord[], site: string, markets: string[]): { tracked: MatrixRow[]; alsoRanking: MatrixRow[]; otherCountries: ViewRow[] }`: port RR `src/lib/gscView.ts` `buildMarketView` (lines 46-102) with the three changes: records are `TrackedRecord` (site compared lower-case, no `isReported`/`normalizeCountry`; country compared as given), `ahrefs` is copied as given when the cell's `ahrefs === null` (first record wins; no `parsePosition`), and `normalizeKeyword` is the local one. Impression-weighted merge of spacing variants, `addKnown`, cell shape and row ordering are unchanged.

- [ ] **Step 1: Failing tests** `google.test.ts` (jsdom default env is fine): port from RR `src/lib/gscView.test.ts` the `buildMarketView` describe (lines 94-164) and the `buildMarketView from Ahrefs rows` merge/other-country cases, adapting fixtures to `TrackedRecord`; and from `src/lib/gscCompare.test.ts` the `compactCount` describe (lines 60+). Names to keep: `gives each keyword this site tracks one row, with Google and Ahrefs per market`; `keeps a tracked keyword Google has no data for, with no total`; `puts untracked searches in our markets under "also ranking", one row per search`; `lists searches outside our markets separately, tracked keywords included`; `merges Google searches that differ only in spacing into one cell, weighting the position by impressions`; `has every market in every row`. New: `ahrefs 'NR' stays 'NR' and a missing record leaves ahrefs null`; `a record for another site is ignored`; `a record in a country that is not a market is ignored`; `site match is case-insensitive`; `normalizeKeyword collapses spaces, trims, lower-cases and NFC-normalises ('é' composed vs decomposed are equal)`; `countryName('AU') is 'Australia', countryName('ZZZ-bad') returns the input`; `compactCount` cases as RR.
- [ ] **Step 2:** `npx vitest run src/kit/rules/google.test.ts` -> FAIL.
- [ ] **Step 3: Implement**; add `export * from "./google";` to `src/kit/rules/index.ts`.
- [ ] **Step 4:** `npx vitest run src/kit/rules/google.test.ts` -> PASS; `npm run typecheck` -> PASS.
- [ ] **Step 5: Commit** `git add src/kit/rules/google.ts src/kit/rules/google.test.ts src/kit/rules/index.ts` then `git commit -m "feat(kit): google rules, types and market view"`

### Task K2: Rules, part 2: sort, filter, labels, site colours

**Files:** Modify `src/kit/rules/google.ts`, `src/kit/rules/google.test.ts`.

**Interfaces (produces):**
- `PAGE_STEP = 200`; `type MatrixSort = { key: string; dir: 'asc' | 'desc' }`; `DEFAULT_MATRIX_SORT = { key: 'impressions', dir: 'desc' }`; `sortMatrix(rows, sort)`, `nextMatrixSort(current, key)`, `filterMatrix(rows, { search, page1 })` (RR lines 105-144, verbatim logic)
- `type GscFilters = { countries: string[]; search: string; page1: boolean }`; `filterView(rows, f)`; `type SortKey = 'query'|'country'|'position'|'clicks'|'impressions'`; `type Sort = { key: SortKey; dir }`; `DEFAULT_SORT`; `sortView(rows, sort)`; `nextSort(current, key)`; `countryFilterLabel(selected)`; `countriesOf(rows)` (RR lines 146-198, verbatim logic)
- `type GscDays = 7 | 28 | 90`; `readDays(raw: string | null | undefined): GscDays` (28 for anything else; apps use it to parse `?days=`)
- `siteMatrixColors(isMain: boolean, slot: number): { headerBg: string; cellBg: string }`: main -> `var(--mx-col-purple-h)`/`var(--mx-col-purple-c)`; otherwise by `slot % 4` over grey, yellow, green, magenta (`var(--mx-col-<name>-h)`/`-c`), same order as RR `matrixStyle.ts` `BP_PALETTE`. Apps pass `slot = index - 1` (main excluded), matching the kit `RankingMatrix` `paletteSlot`.

- [ ] **Step 1: Failing tests:** port RR `gscView.test.ts` describes `sortMatrix`, `nextMatrixSort`, `filterMatrix`, `filterView`, `sortView` (incl. `sortView with unknown figures`), `nextSort`, `countryFilterLabel`, `countriesOf` (lines 69-285) unchanged in assertions. New: `readDays` (`'7'->7`, `'90'->90`, `'30'/''/null/'abc'->28`); `siteMatrixColors(true,0)` is purple, `(false,0)` grey, `(false,1)` yellow, `(false,4)` grey again; `PAGE_STEP is 200`.
- [ ] **Step 2:** run -> FAIL. **Step 3:** implement. **Step 4:** `npx vitest run src/kit/rules/google.test.ts` -> PASS.
- [ ] **Step 5: Commit** `git add src/kit/rules/google.ts src/kit/rules/google.test.ts` then `git commit -m "feat(kit): google sort, filter, labels and site colours"`

### Task K3: `GoogleMarketMatrix`, `GoogleKeywordTable`, `CountryFilter`

**Files:** Create `src/kit/GoogleMarketMatrix.tsx`, `GoogleKeywordTable.tsx`, `CountryFilter.tsx` and a `*.test.tsx` for each. (Do not export yet; K4 does.)

**Interfaces:**
- `GoogleMarketMatrix` props (RR `GoogleMarketMatrix.tsx` minus `source`, `ahrefsAsOf`): `{ site: string; isMain: boolean; headerBg: string; cellBg: string; periodLabel: string | null; days: number; markets: string[]; tracked: MatrixRow[]; alsoRanking: MatrixRow[]; alsoTotal: number; sort: MatrixSort; onSort(key: string): void; weekLabel: string | null; nrText: string; trackedNote: string | null }`. Port the markup, `aria-sort`, tooltips (Google wording only, `A <pos>` / `A NR` line), the `MAIN`/`BP` header label, the date band (`periodLabel ?? 'Google Search Console'`, chip `Google · last {days} days`, `A = Ahrefs, week of {weekLabel}`), and the band text `Also ranking on Google · not tracked · N`. Colours: `var(--band-date)`, `#FFFFFF` band text, `var(--mx-ink)` header text, `var(--mx-border)`, `var(--mx-bg)`, `var(--mx-totals-header-bg)`/`var(--mx-totals-cell-bg)` (inline, as RR does). Imports `compactCount`, `countryName` and the types from `./rules/google`.
- `GoogleKeywordTable` props: `{ rows: ViewRow[]; sort: Sort; onSort(key: SortKey): void }`: RR `KeywordTable` Google columns only (Search, Country, `Avg position` with `title` = `AVG_POSITION_TIP`, Clicks, Impressions). Export `AVG_POSITION_TIP = "Google's average position over the period, weighted by how often the site was shown. It is not a single check like the Rankings tab."` from this file. Empty -> `Nothing matches the filters.`
- `CountryFilter` props `{ options: string[]; selected: string[]; onChange(next: string[]): void }`: port RR `CountryFilter.tsx` (button labelled by `countryFilterLabel`, search box, `All countries`, tick per country showing `countryName`), keeping its outside-click/Escape closing, with `lucide-react` icons only.

- [ ] **Step 1: Failing tests** (Testing Library + user-event + jest-dom, as `FilterBar.test.tsx`):
  - Matrix: `renders one header per market and a keyword column`; `shows Google position with compact impressions in brackets and the A line for a tracked cell ('3.0', '(100)', 'A 1')`; `shows A NR for a tracked NR cell and no A line for ahrefs null`; `a cell with no Google data shows a dash`; `tracked keyword is bold, also-ranking row is not`; `shows the band 'Also ranking on Google · not tracked · 1,234' and the 'Nothing to show.' note when alsoTotal is 0`; `trackedNote replaces the tracked rows; empty tracked with no note says 'No tracked keyword matches the filters.'`; `clicking Keyword, a market and Impressions headers calls onSort('query'|'AU'|'impressions') and aria-sort reflects the active column`; `the band shows the period label and 'Google · last 28 days', and the A chip only when weekLabel is set`; `tooltip on a cell names the country and says nrText lower-cased for NR`.
  - Table: `renders Google columns`, `header click calls onSort with the key and the active column has aria-sort`, `country cell title is the country name`, `empty state`.
  - CountryFilter: `button says All countries then the selection`; `opens, filters options by code or name, toggles a country, All countries clears`; `closes on Escape`.
- [ ] **Step 2:** `npx vitest run src/kit/GoogleMarketMatrix.test.tsx src/kit/GoogleKeywordTable.test.tsx src/kit/CountryFilter.test.tsx` -> FAIL.
- [ ] **Step 3: Implement** (port from RR; strip RR-only vars and the `source` branches).
- [ ] **Step 4:** same command + `npx vitest run src/kit/kit-seam.guard.test.ts` -> PASS.
- [ ] **Step 5: Commit** `git add src/kit/GoogleMarketMatrix.tsx src/kit/GoogleMarketMatrix.test.tsx src/kit/GoogleKeywordTable.tsx src/kit/GoogleKeywordTable.test.tsx src/kit/CountryFilter.tsx src/kit/CountryFilter.test.tsx` then `git commit -m "feat(kit): GoogleMarketMatrix, GoogleKeywordTable and CountryFilter"`

### Task K4: `RealKeywordsView`, exports, 0.6.0, pack

**Files:** Create `src/kit/RealKeywordsView.tsx`, `src/kit/RealKeywordsView.test.tsx`; Modify `src/kit/index.ts`, `package.json` (version), `package-lock.json` (version fields only, via `npm version 0.6.0 --no-git-tag-version`), optionally `README.md` (one short section listing the new exports).

**Interfaces (produces):**
```ts
export type RealKeywordsState =
  | { status: "loading" }
  | { status: "ready"; payload: { property: string | null; startDate?: string | null; dataUpTo?: string | null; truncated?: boolean; rows?: SearchRow[] } }
  | { status: "error"; message: string }
  | { status: "not_connected" }
  | { status: "reconnect" };
export type RealKeywordsSite = { id: string; label: string; domain: string; headerBg: string; cellBg: string; isMain: boolean };
export type RealKeywordsViewProps = {
  sites: RealKeywordsSite[]; siteId: string; days: 7 | 28 | 90;
  onSiteChange(id: string): void; onDaysChange(days: 7 | 28 | 90): void;
  state: RealKeywordsState; tracked: TrackedRecord[]; markets: string[];
  nrText: string; weekLabel: string | null; onRetry(): void;
  copy?: Partial<{ notConnected: string; reconnect: string; unavailable: string }>;
};
export function RealKeywordsView(props: RealKeywordsViewProps): JSX.Element
```
Behaviour (port of RR `RealKeywordsTab.tsx` body, no fetching, routing, auth or Connect UI):
- Header: `<select aria-label="Site">` (option text `label`), `<select aria-label="Period">` (`Last 7/28/90 days`), and `Google data up to <date>` when `payload.dataUpTo` is set (format with the kit's `formatDisplayDate` from `./rules/display-date`, e.g. `Nov 25, 2026`; check its signature before use).
- `loading` -> `Loading Google Search Console data…`. `error` -> message plus a `Try again` button (`onRetry`). `not_connected` -> `copy.notConnected ?? "The Google connection is managed in Ranking Reports and needs an admin there."`; `reconnect` -> `copy.reconnect ?? "The Google connection is managed in Ranking Reports and needs an admin there."` (no Connect button either way). A caller-supplied `unavailable` copy is what apps put in `error.message`; the view renders `copy.unavailable` only if `message` is empty.
- `ready` with `property === null` -> `<domain> isn't in the connected Search Console account.` (domain of the selected site). `ready` with no rows and no tracked matches -> `Google shows no searches for this site in the last N days`.
- `ready` otherwise: search input (`aria-label="Search keywords"`), checkbox `Page 1 only`, counts line `N keywords in our markets · M searches elsewhere`, truncated note `Showing the top 25,000 searches by clicks`, section `Our markets` with the markets list and legend (`Each cell is Google's average position, with its impressions in brackets. "A" is this site's Ahrefs position in the week of <weekLabel>; NR means <nrText lower-cased>.`; the `"A" ...` sentence only when `weekLabel`), `GoogleMarketMatrix` (colours from the selected site), `Show more` (PAGE_STEP 200) when also-ranking rows exceed the shown count, section `Other countries · not tracked` with count, `CountryFilter`, `GoogleKeywordTable`, `Show more`. `trackedNote` = null when tracked rows exist, else `No Ahrefs keywords are tracked for <domain>.` (when `weekLabel` is set) or `No Ahrefs week is loaded yet.`. Filters (countries, search, page1, sorts, shown counts) reset when `siteId` changes.
- Internal state only for filters/sorts/paging; everything derived with `useMemo`.

- [ ] **Step 1: Failing tests** (`RealKeywordsView.test.tsx`, fixtures: 2 sites, markets `['AU','CA']`, rows incl. an `'NZ'` row, tracked records for site 1):
  `loading shows the loading text`; `error shows the message and Try again calls onRetry`; `not_connected and reconnect show the managed-in-RR copy and no Connect button`; `copy overrides are used`; `not in GSC shows "<domain> isn't in the connected Search Console account."`; `ready renders header with Google data up to Nov 25, 2026`; `site and period selects call onSiteChange / onDaysChange with the value (days as a number)`; `tracked keyword row appears first with the A line, untracked in-market search appears under Also ranking, NZ row only in Other countries`; `clicking a market header sorts the matrix; clicking Impressions in the table sorts the list`; `Page 1 only hides keywords worse than 10`; `search filters both`; `Countries dropdown narrows the other-countries list`; `Show more appears above 200 also-ranking rows and reveals 200 more` (generate 450 rows; expect 200 then 400 rendered rows); `Show more for the other-countries list`; `switching siteId resets search and filters`; `truncated note`; `weekLabel null hides the A sentence and band chip`.
- [ ] **Step 2:** FAIL. **Step 3:** implement; update `src/kit/index.ts` to export `RealKeywordsView`, `GoogleMarketMatrix`, `GoogleKeywordTable`, `CountryFilter`, `AVG_POSITION_TIP` and the types `RealKeywordsViewProps`, `RealKeywordsState`, `RealKeywordsSite`, and the rule types `SearchRow`, `TrackedRecord` etc. via the existing "types that live with the rules" re-export block (add `SearchRow, TrackedRecord, MatrixRow, MatrixCell, GscDays`). Run `npm version 0.6.0 --no-git-tag-version`.
- [ ] **Step 4: Full gate:** `npm run typecheck && npm test && npm run build && npm run smoke` -> all PASS (smoke must still find `use client` on the component chunk; if the build output shows `RealKeywordsView` missing from `dist/kit.d.ts`, fix the barrel). Then `npm pack` and confirm `optinet-solutions-sandbx-dashboard-ui-0.6.0.tgz` exists in the worktree root (it is untracked; do not commit it; note its absolute path for Parts T and U). Check with `tar -tzf` that `package/dist/kit.js`, `kit-rules.js`, `kit.css` are inside.
- [ ] **Step 5: Commit** `git add src/kit/RealKeywordsView.tsx src/kit/RealKeywordsView.test.tsx src/kit/index.ts package.json package-lock.json` (+ `README.md` if edited) then `git commit -m "feat(kit): RealKeywordsView and 0.6.0"`

---

# PART T: TryBet (directory: `C:\Users\user\AI Projects\TryBet-Dashboard-google`, branch `feat/real-keywords-google`)

Setup: worktree + `NODE_AUTH_TOKEN="$(cat ~/.npm-packages-token)" npm ci`, then edit `package.json` to `"@optinet-solutions-sandbx/dashboard-ui": "^0.6.0"` (do not run a registry install for it), then `npm install --no-save "C:\Users\user\AI Projects\dashboard-ui-google\optinet-solutions-sandbx-dashboard-ui-0.6.0.tgz"`. Confirm `node_modules/@optinet-solutions-sandbx/dashboard-ui/package.json` says 0.6.0. Baseline `npx vitest run` and `npx tsc --noEmit` green. `package-lock.json` still says 0.5.x for the kit until release: that is expected; do not commit lock changes in this part (leave the lock out of every `git add`).

### Task T1: Feed client `src/lib/gsc/feed.ts` and env

**Files:** Create `src/lib/gsc/feed.ts`, `src/lib/gsc/feed.test.ts`; Modify `.env.local.example`.

**Interfaces (produces):**
```ts
export const RR_UNAVAILABLE = "Google data is unavailable right now (Ranking Reports didn't answer). Try again in a minute.";
export type GscPayload = { property: string | null; startDate?: string | null; dataUpTo?: string | null; truncated?: boolean; rows?: SearchRow[] };   // SearchRow type-imported from the kit rules
export type GscFeedResult =
  | { status: "ready"; payload: GscPayload }
  | { status: "not_connected" } | { status: "reconnect" }
  | { status: "error"; message: string };
export type GscCoverageResult =
  | { status: "ready"; coverage: { domain: string; properties: string[] }[] }
  | { status: "not_connected" } | { status: "reconnect" } | { status: "error"; message: string };
export type FetchLike = typeof fetch;
export function fetchGscKeywordsFromRR(domain: string, days: 7 | 28 | 90, fetchImpl?: FetchLike): Promise<GscFeedResult>
export function fetchGscCoverageFromRR(domains: string[], fetchImpl?: FetchLike): Promise<GscCoverageResult>
```
Module starts with `import "server-only"` (TB aliases it in tests). Reads `process.env.RR_GSC_FEED_URL` (origin; strip trailing `/`; path `/api/gsc-feed` appended; `?domain=&days=` or `?coverage=` joined with `encodeURIComponent` on each part) and `process.env.RR_GSC_FEED_SECRET` per call. Request: `GET`, header `Authorization: Bearer <secret>`, `redirect: "manual"`, `signal: AbortSignal.timeout(58_000)`, no retry. Mapping: 200 with `ok:true` and a `property` key (or `coverage` array) -> ready; 409 + `code` `not_connected`/`reconnect` -> that status; 401 -> `error` with `RR_GSC_FEED_SECRET is not accepted by Ranking Reports. Check that it matches an entry in GSC_FEED_SECRETS there.`; 500 whose body error mentions `GSC_FEED_SECRETS` -> `error`: `Ranking Reports has no feed secret configured (GSC_FEED_SECRETS).`; unset/invalid `RR_GSC_FEED_URL` or unset `RR_GSC_FEED_SECRET` -> `error` naming the missing variable; 400 -> `error` `Ranking Reports refused the request.`; network error, timeout, 3xx, 5xx, non-JSON, wrong shape -> `error` `RR_UNAVAILABLE`. Messages never contain the URL, host or secret.

- [ ] **Step 1: Failing tests** (`// @vitest-environment node`, injected `fetchImpl`, env set/restored per test): `calls <origin>/api/gsc-feed with domain, days and the bearer header` (assert URL, headers, `redirect: 'manual'`, signal is an AbortSignal); `trailing slash on the URL is tolerated`; `200 payload -> ready with the payload untouched`; `property:null -> ready`; `409 not_connected/reconnect map through`; `401 -> operator error naming RR_GSC_FEED_SECRET, not its value`; `500 GSC_FEED_SECRETS wording -> operator error`; `timeout (fetchImpl rejects with a TimeoutError DOMException) -> RR_UNAVAILABLE`; `network TypeError -> RR_UNAVAILABLE`; `502 -> RR_UNAVAILABLE`; `HTML/non-JSON body -> RR_UNAVAILABLE`; `fetch called exactly once on failure (no retry)`; `missing env vars -> error naming the variable and fetch not called`; `no error message contains the secret or the URL host` (loop over all failure cases, assert against the configured values); coverage: `joins hosts with commas encoded`, `ready/409/401/unavailable mapping`.
- [ ] **Step 2:** `npx vitest run src/lib/gsc/feed.test.ts` -> FAIL.
- [ ] **Step 3: Implement.** `.env.local.example`: add after the Ahrefs block a comment (what it is, server-only, RR origin e.g. `https://ranking-reports-alpha.vercel.app`, secret is the `trybet` entry's value from RR's `GSC_FEED_SECRETS`) then `RR_GSC_FEED_URL=` and `RR_GSC_FEED_SECRET=`.
- [ ] **Step 4:** `npx vitest run src/lib/gsc/feed.test.ts scripts/lib/env-example.test.ts` -> PASS.
- [ ] **Step 5: Commit** `git add src/lib/gsc/feed.ts src/lib/gsc/feed.test.ts .env.local.example` then `git commit -m "feat(gsc): server-only client for Ranking Reports' Google feed"`

### Task T2: Route `GET /api/gsc/keywords`

**Files:** Create `src/app/api/gsc/keywords/route.ts`, `src/app/api/gsc/keywords/route.test.ts`.

**Interfaces:**
- Produces: `export const maxDuration = 60`, `export async function GET(req: Request)`. Query `site=<uuid>` and `days=7|28|90`. Flow: `getCurrentUser()` (null -> 401 `{ ok:false, error:'Sign in first' }`; the proxy already gates, this is defence in depth); validate `days` (400) and that `site` is a uuid-looking string (400); `createServerSupabaseClient()` then `.from("sites").select("domain").eq("id", site).eq("active", true).maybeSingle()` (error -> 500 operator message; no row -> 400 `{ ok:false, error:'Unknown site' }`); `fetchGscKeywordsFromRR(domain.toLowerCase(), days)`; answer `200` with the kit-shaped state: `{ status:'ready', payload } | { status:'not_connected' } | { status:'reconnect' } | { status:'error', message }`. Header `Cache-Control: no-store`.
- Consumes: T1 module (mock it with `vi.mock("@/lib/gsc/feed")`), `@/lib/auth` `getCurrentUser`, `@/lib/supabase/server`.

- [ ] **Step 1: Failing tests** (pattern of `src/app/api/assistant/route.test.ts`: mock `@/lib/auth` with `importOriginal`, mock the supabase server client with a chainable `from().select().eq().eq().maybeSingle()` double that records the `.eq` calls): `401 when signed out and the feed is not called`; `400 for missing/invalid site and for days 30 or missing`; `400 Unknown site when no active row (assert .eq('active', true) was applied)`; `never reads a domain from the query string (?domain=evil.com is ignored; the feed is called with the site's domain)`; `ready payload passes through as {status:'ready', payload}`; `not_connected, reconnect and error states pass through at HTTP 200`; `500 operator message when the sites read errors`; `response has Cache-Control: no-store`; `file source contains no PUBLIC_PATHS edit` is covered by T3's proxy test (see below).
  Also add to the same test file a guard: `src/proxy.ts keeps /api/gsc session-gated` (read the file text; assert `PUBLIC_PATHS` line does not contain `/api/gsc`).
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** `npx vitest run src/app/api/gsc` -> PASS.
- [ ] **Step 5: Commit** `git add src/app/api/gsc/keywords/route.ts src/app/api/gsc/keywords/route.test.ts` then `git commit -m "feat(gsc): session-gated /api/gsc/keywords route resolving site ids to domains"`

### Task T3: Tracked records and the Google panel

**Files:** Create `src/lib/gsc/tracked.ts`, `src/lib/gsc/tracked.test.ts`, `src/components/ranking/GoogleKeywordsPanel.tsx`, `src/components/ranking/GoogleKeywordsPanel.test.tsx`.

**Interfaces:**
- `tracked.ts` (pure, no `server-only`): `buildTracked(rows: MatrixRankingRow[], sites: { id: string; domain: string }[], countryCodes: string[]): { records: TrackedRecord[]; latestWeek: string | null }`. Latest week = max `week_date` over `rows` (string compare); keep rows of that week whose `site_id` is in `sites` and `country_code` is in `countryCodes`; map `{ site: domain.toLowerCase(), keyword: keyword_text, country: country_code, ahrefs: position ?? "NR" }`. A site/keyword/country with no row yields no record. (`MatrixRankingRow` from `@/lib/ranking/matrix`; `TrackedRecord` type from the kit rules.)
- `GoogleKeywordsPanel` (`"use client"`): props `{ sites: { id: string; display_name: string; domain: string }[]; rows: MatrixRankingRow[]; countryCodes: string[]; initialSiteId: string; initialDays: 7 | 28 | 90 }`. Builds kit `sites` (`label = display_name`, `domain`, colours `siteMatrixColors(i === 0, i - 1)`, `isMain = i === 0`; order = the incoming list order, which is `sort_order`), computes `buildTracked`, `nrText = unrankedText(latestWeek)` (`@/lib/ranking/unranked`), `weekLabel = latestWeek ? formatDisplayDate(latestWeek) : null` (kit rules), `markets = countryCodes`. State: `siteId`, `days`, `attempt`, and `stored: { key: string; state: RealKeywordsState } | null`. Effect on `[siteId, days, attempt]`: `AbortController`, `fetch("/api/gsc/keywords?site=...&days=...", { signal })`, on JSON set `stored = { key: \`${siteId}|${days}\`, state }` only inside the promise callback and only if not aborted; non-OK or thrown -> `{ status:"error", message: RR_UNAVAILABLE_COPY }` (the same string as `RR_UNAVAILABLE`; define the constant in a client-safe `src/lib/gsc/copy.ts` and import it from `feed.ts` too, so the client does not import `server-only`). Render state: `stored?.key === current key ? stored.state : { status: "loading" }`. `onSiteChange/onDaysChange` set state and `window.history.replaceState(null, "", url)` writing `view=google`, `gsite=<id>` and `days=<n>`, and leaving `site` (the Rankings board's own filter) untouched, as RR does (ruling P-1). `onRetry` bumps `attempt`.

- [ ] **Step 1: Failing tests:**
  `tracked.test.ts`: `uses only the latest week`; `maps a null position to 'NR' and a number to itself`; `a site/keyword/country with no row produces no record`; `ignores rows for unknown sites and for countries not in countryCodes`; `lower-cases the domain`; `null latestWeek for no rows`.
  `GoogleKeywordsPanel.test.tsx` (jsdom; `vi.stubGlobal('fetch', ...)` returning kit-state JSON; render with the real kit): `fetches /api/gsc/keywords with the initial site and days and shows the loading text first`; `renders a ready state: tracked keyword with its A line, markets CA/NZ/IE/NO columns`; `NR uses 'Not in the first ~20' for an Ahrefs-era week and 'Not in top 100' for an older one (assert tooltip or legend text)`; `site change aborts the first request (signal.aborted) and never paints the old answer under the new site (resolve the old fetch late and assert it is not shown)`; `period change refetches with the new days and replaceState carries days`; `not_connected shows the managed-in-Ranking-Reports copy and no button named Connect`; `error state shows the message and Try again refetches`; `fetch rejection shows the unavailable copy`; `property null shows "<domain> isn't in the connected Search Console account."`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** `npx vitest run src/lib/gsc src/components/ranking/GoogleKeywordsPanel.test.tsx && npx tsc --noEmit && npx eslint src/lib/gsc src/components/ranking` -> PASS (fix any React Compiler lint: no synchronous setState in the effect).
- [ ] **Step 5: Commit** `git add src/lib/gsc/tracked.ts src/lib/gsc/tracked.test.ts src/lib/gsc/copy.ts src/lib/gsc/feed.ts src/components/ranking/GoogleKeywordsPanel.tsx src/components/ranking/GoogleKeywordsPanel.test.tsx` then `git commit -m "feat(ranking): Google keywords panel on the kit view, tracked records from the latest week"`

### Task T4: `?view=google` on `/ranking` with the tab bar

**Files:** Create `src/components/ranking/RankingTabs.tsx`, `src/components/ranking/RankingTabs.test.tsx`; Modify `src/app/(app)/ranking/page.tsx`, `src/app/(app)/ranking/page.test.tsx`.

**Interfaces:**
- `RankingTabs` (server-safe, uses `next/link`): props `{ active: "rankings" | "google"; site?: string }`. Two links styled as tabs, labels exactly `Rankings (Ahrefs)` (href `/ranking` + `?site=<site>` when given) and `Real keywords (Google)` (href `/ranking?view=google` + `&site=<site>`); the active one has `aria-current="page"`. Wrap in `<nav aria-label="Ranking views">`.
- Page: signature becomes `RankingPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> })`. `const sp = (await searchParams) ?? {}`; `view = first(sp.view) === "google" ? "google" : "rankings"`. The sites select becomes `select("id, display_name, domain")` (ordered by `sort_order`). Google view: render `<><RankingTabs active="google" site={site} /><GoogleKeywordsPanel sites={siteList} rows={rows} countryCodes={countryCodes} initialSiteId={...} initialDays={readDays(first(sp.days))} /></>` where `initialSiteId` = `first(sp.gsite)` if it is in the list, else `first(sp.site)` if in the list, else the first site; skip every editor-only read (keywords/countries/sync runs) in this view. Rankings view: `<RankingTabs active="rankings" />` above the unchanged `RankingBoard` (pass `sites` with `domain` extra: the board's prop type stays `{id, display_name}` so map before passing or widen the type; do not change the board's behaviour). Update the stale comment "so the page takes no search params".

- [ ] **Step 1: Failing tests:** `RankingTabs.test.tsx`: `renders both labels exactly`, `active tab has aria-current`, `hrefs keep ?site=`. `page.test.tsx` (extend the existing harness): `default view renders the tab bar and the board (existing assertions unchanged)`; `?view=google renders GoogleKeywordsPanel (mock it with a marker that echoes props) and not the board, with sites carrying domain, initialSiteId from ?gsite, else ?site, else first site, and days parsed (30 -> 28)`; `google view does not read keywords/ranking_sync_runs tables for an editor` (assert on the supabase double's `from()` calls); `unknown ?site falls back to the first site`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** `npx vitest run "src/app/(app)/ranking" src/components/ranking` -> PASS; `npx tsc --noEmit`, `npx eslint .` -> PASS.
- [ ] **Step 5: Commit** `git add "src/app/(app)/ranking/page.tsx" "src/app/(app)/ranking/page.test.tsx" src/components/ranking/RankingTabs.tsx src/components/ranking/RankingTabs.test.tsx` then `git commit -m "feat(ranking): Real keywords (Google) view behind ?view=google with a tab bar"`

### Task T5: Coverage panel on `/users`, TB final gate

**Files:** Create `src/components/users/GscCoveragePanel.tsx`, `src/components/users/GscCoveragePanel.test.tsx`; Modify `src/app/(app)/users/page.tsx` (+ its test file if one exists: `ls "src/app/(app)/users"`; create `page.test.tsx` there if none).

**Interfaces:**
- `GscCoveragePanel` (async server component): props `{ sites: { display_name: string; domain: string }[]; fetchCoverage?: typeof fetchGscCoverageFromRR }` (default import from T1). Calls `fetchCoverage(sites.map(s => s.domain.toLowerCase()))`. Renders inside `PANEL` chrome: heading `Search Console`, line `Search Console: N of M sites found` (N = sites with `properties.length > 0`), and a list of not-found sites (display name and domain) under `Not found in Search Console:`; when all are found, `All sites found.` Non-ready results render one muted line: `not_connected`/`reconnect` -> `The Google connection is managed in Ranking Reports and needs an admin there.`; `error` -> its message. No Connect button. Never throws.
- Users page: after the profiles panel, read active sites (`supabase.from("sites").select("display_name, domain").eq("active", true).order("sort_order")` through `unwrap`) and render `<GscCoveragePanel sites={...} />`. The page stays admin-only through the existing `requireAdminOnlyPage()`.

- [ ] **Step 1: Failing tests:** panel with an injected `fetchCoverage` stub (await the async component with `render(await GscCoveragePanel({...}))`): `shows "Search Console: 3 of 5 sites found" and names the two not found`; `all found`; `not_connected and reconnect show the managed-in-Ranking-Reports line`; `error shows its message`; `a fetchCoverage that throws renders a muted line, not a crash`; `hosts are sent lower-cased, in site order`. Users page test: `still redirects non-admins (existing)`; `renders the coverage panel for an admin with the active sites only`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** the two test files PASS.
- [ ] **Step 5: Final TB gate:** `npx tsc --noEmit`, `npx eslint .`, `npx vitest run` (rerun any timed-out file alone), then the `next build` command from Global Constraints with the real `.env.local` of the main checkout (it loads SSO env). All must pass; report anything that fails before committing.
- [ ] **Step 6: Commit** `git add src/components/users/GscCoveragePanel.tsx src/components/users/GscCoveragePanel.test.tsx "src/app/(app)/users/page.tsx"` (plus the users page test file if created/edited) then `git commit -m "feat(users): Search Console coverage panel served by Ranking Reports"`

---

# PART U: UK-Sites (directory: `C:\Users\user\AI Projects\UKSites-Dashboard-google`, branch `feat/real-keywords-google`)

Setup: worktree from `origin/master`, `NODE_AUTH_TOKEN="$(cat ~/.npm-packages-token)" npm ci` (UK needs the private-npm workaround noted in `memory/uksites-ahrefs-sync.md`: if `npm ci` fails on the scoped registry, read `.npmrc`/that note and follow it, never printing the token), set `"@optinet-solutions-sandbx/dashboard-ui": "^0.6.0"` in `package.json`, then `npm install --no-save "<abs path to the 0.6.0 tgz>"`. Do not commit lock changes. Baseline: `npx tsc --noEmit && npx vitest run --exclude "**/*.localdb.test.ts"` green. UK uses single quotes and no semicolons; tests sit in `__tests__/`.

### Task U1: Feed client, domain helper and env

**Files:** Create `src/lib/gsc/feed.ts`, `src/lib/gsc/copy.ts`, `src/lib/gsc/domain.ts`, `src/lib/gsc/__tests__/feed.test.ts`, `src/lib/gsc/__tests__/domain.test.ts`; Modify `.env.example`.

**Interfaces:** `feed.ts` and `copy.ts` are the same contract as TB Task T1 (same exported names, types, messages, env vars `RR_GSC_FEED_URL`/`RR_GSC_FEED_SECRET`, 58 s timeout, no retry, `redirect: 'manual'`, `import 'server-only'` in `feed.ts` only; `SearchRow` type-imported from `@optinet-solutions-sandbx/dashboard-ui/kit/rules`). Write it from the T1 spec; do not import across repos. The operator message for a 401 and the other mapped messages are identical to T1's. `domain.ts`: `export function siteDomain(url: string): string | null` = `host(url)` (from `@/lib/url`), cut at the first `/`, `?` or `#`, lower-cased, trimmed; `null` when the result is not a plausible hostname (same regex as RR's `HOSTNAME_RE`: `^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$`).
- `.env.example`: add a commented block (what it is, server-only, RR origin, secret is the `uksites` entry of RR's `GSC_FEED_SECRETS`) and `RR_GSC_FEED_URL=` / `RR_GSC_FEED_SECRET=`.

- [ ] **Step 1: Failing tests:** `feed.test.ts` = the T1 list verbatim (injected `fetchImpl`; env restored). `domain.test.ts`: `strips the scheme: 'https://los-vegas.co.uk' -> 'los-vegas.co.uk'`; `lower-cases`; `drops a path: 'https://x.co.uk/play' -> 'x.co.uk'`; `keeps www.`; `a bare host works`; `returns null for 'localhost', '', 'https://'`.
- [ ] **Step 2:** `npx vitest run src/lib/gsc` -> FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5: Commit** `git add src/lib/gsc .env.example` then `git commit -m "feat(gsc): server-only client for Ranking Reports' Google feed, site domain helper"`

### Task U2: Route `GET /api/gsc/keywords`

**Files:** Create `src/app/api/gsc/keywords/route.ts`, `src/app/api/gsc/keywords/__tests__/route.test.ts`.

**Interfaces:** `export const runtime = 'nodejs'`, `export const maxDuration = 60`, `GET(req: Request)` with `?brand=<slug>&site=<siteId>&days=`. Flow: `getSessionUser()` (null -> 401 `{ ok:false, error:'Sign in first' }`); validate `days` (400) and `site` as a positive integer (400); `createClient()` from `@/lib/supabase/server`; read the brand by slug (`getBrandBySlug` from `@/lib/data/brands`; none -> 400 `Unknown brand`); read the site: `.from('sites').select('url').eq('id', siteId).eq('brand_id', brand.id).eq('category', 'BP').eq('is_active', true).maybeSingle()` (error -> 500; none -> 400 `Unknown site`); `siteDomain(url)` (null -> 400 `Unknown site`); `fetchGscKeywordsFromRR(domain, days)`; HTTP 200 with the kit state JSON as in TB T2; `Cache-Control: no-store`.

- [ ] **Step 1: Failing tests** (pattern of `src/app/api/assistant/__tests__/route.test.ts`): same list as TB T2 plus `400 when the site belongs to another brand`, `400 for an LP site, and for an inactive one` (assert the `.eq('category','BP')` and `.eq('is_active', true)` filters and `.eq('brand_id', <brand.id>)` were applied), `domain comes from the stored url ('https://x.co.uk/play' -> 'x.co.uk')`, `a stored url that is not a hostname -> 400`. Guard test: `src/proxy.ts CRON_ROUTES does not contain /api/gsc` (read file text).
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** `npx vitest run src/app/api/gsc` -> PASS.
- [ ] **Step 5: Commit** `git add src/app/api/gsc/keywords/route.ts src/app/api/gsc/keywords/__tests__/route.test.ts` then `git commit -m "feat(gsc): session-gated /api/gsc/keywords route scoped to the brand's active BP sites"`

### Task U3: Tracked records, Google panel, `?view=google`

**Files:** Create `src/lib/gsc/tracked.ts`, `src/lib/gsc/__tests__/tracked.test.ts`, `src/app/(dashboard)/[brand]/ranking/GoogleKeywordsPanel.tsx`, `src/app/(dashboard)/[brand]/ranking/RankingTabs.tsx`, `src/app/(dashboard)/[brand]/ranking/__tests__/GoogleKeywordsPanel.test.tsx`, `.../RankingTabs.test.tsx`; Modify `src/app/(dashboard)/[brand]/ranking/page.tsx`, `.../__tests__/page.test.tsx`.

**Interfaces:**
- `tracked.ts`: `buildTracked(rows: RankingHistoryRow[], domains: { siteId: number; domain: string }[]): { records: TrackedRecord[]; latestWeek: string | null }`. `rows` MUST be the UK-wide history (`getRankingHistory(brand.id, undefined, UK_WIDE)` then `buildRankingHistory`); latest week = max `date`; for each row of that week and each domain, `cell = row.cells['site:<siteId>']`; no cell -> no record (not checked); `cell.value >= UNRANKED` (101) -> `'NR'`; else the number. Record `{ site: domain, keyword: row.extra.term, country: 'GB', ahrefs }`. Cities are never read (the history is UK-wide only).
- `RankingTabs` (server-safe): props `{ brandSlug: string; active: 'rankings' | 'google'; site?: string }`; same labels and `aria-current` as TB T4; hrefs `/${brandSlug}/ranking[?site=]` and `/${brandSlug}/ranking?view=google[&site=]`.
- `GoogleKeywordsPanel` (client): props `{ brandSlug: string; sites: { id: string; label: string; domain: string }[]; rows: RankingHistoryRow[]; domains: { siteId: number; domain: string }[]; initialSiteId: string; initialDays: 7 | 28 | 90 }`; same state machine and effect discipline as TB T3 (key `site|days`, abort, no synchronous setState in the effect), fetching `/api/gsc/keywords?brand=<slug>&site=<id>&days=<n>`; kit sites colours `siteMatrixColors(i === 0, i - 1)`, `isMain = i === 0`; `markets = ['GB']`; `nrText = unrankedFor(latestWeek, 'United Kingdom').text` (`@/lib/ranking/kit-model`); `weekLabel` via kit `formatDisplayDate`; `replaceState` carries `view=google`, `gsite`, `days`, and leaves `site` (the board's filter) untouched, the same as TB (ruling P-1).
- Page: when `first(sp.view) === 'google'`, render `<RankingTabs active='google' .../>` + `GoogleKeywordsPanel`, loading only `getBrandDomains(brand.id)` and `getRankingHistory(brand.id, undefined, UK_WIDE)` (no keyword manager, sync runs, locations or toolbar). Sites = the brand's active BP domains via `getBrandDomains` (order = `sort_order`; first = MAIN); domains with `siteDomain(url) === null` are dropped. `initialSiteId` = `?gsite` if listed, else `?site`, else the first. If the brand has no usable site: render the tabs plus `No sites to show.` Rankings view renders `<RankingTabs active='rankings' .../>` above the unchanged board/keyword manager. A brand that does not exist is still `notFound()`.

- [ ] **Step 1: Failing tests:** `tracked.test.ts`: `uses the latest week only`; `101 becomes 'NR', a number stays`; `a site with no cell for a keyword gets no record`; `country is always 'GB'`; `keyword is the brand's term`; `latestWeek null for empty rows`. Panel tests: the TB T3 panel list adapted (`markets` GB-only column; `NR` wording 'Not in the first ~20' vs 'Not in top 100' by week; stale-answer test; not_connected copy; property null copy). `RankingTabs.test.tsx`: labels exactly, aria-current, brand-slug hrefs. `page.test.tsx` (extend the existing harness; its `vi.mock('@/lib/data/ranking')` list already has `getRankingHistory`): `google view calls getRankingHistory with 'United Kingdom' as the location (UK_WIDE), never with a ?location= city`; `google view does not load keywords, sync runs or override counts`; `google view lists only the brand's BP domains from getBrandDomains and passes the host as domain`; `unknown ?site falls back to the first`; `default view unchanged plus the tab bar`; `notFound for an unknown brand in both views`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** `npx vitest run "src/app/(dashboard)/[brand]/ranking" src/lib/gsc && npx tsc --noEmit && npx eslint "src/app/(dashboard)/[brand]/ranking" src/lib/gsc` -> PASS.
- [ ] **Step 5: Commit** `git add src/lib/gsc/tracked.ts src/lib/gsc/__tests__/tracked.test.ts "src/app/(dashboard)/[brand]/ranking/GoogleKeywordsPanel.tsx" "src/app/(dashboard)/[brand]/ranking/RankingTabs.tsx" "src/app/(dashboard)/[brand]/ranking/page.tsx" "src/app/(dashboard)/[brand]/ranking/__tests__"` then `git commit -m "feat(ranking): Real keywords (Google) view behind ?view=google, GB only, UK-wide Ahrefs line"`

### Task U4: Coverage panel on `/users`, UK final gate

**Files:** Create `src/lib/gsc/coverage.ts`, `src/lib/gsc/__tests__/coverage.test.ts`, `src/app/(dashboard)/users/GscCoveragePanel.tsx`, `src/app/(dashboard)/users/__tests__/GscCoveragePanel.test.tsx`; Modify `src/app/(dashboard)/users/page.tsx` (+ test if present: `ls "src/app/(dashboard)/users"`).

**Interfaces:**
- `coverage.ts`: `export async function listActiveBpSites(): Promise<{ brand: string; url: string; domain: string }[]>`: `createClient()`, `.from('sites').select('url, brands(name)').eq('category','BP').eq('is_active', true).order('sort_order')` through `unwrap`, mapped with `siteDomain` (drop unusable urls), ordered by brand then `sort_order`. Also `export function summarize(sites, coverage)` returning `{ found: number; total: number; missing: { brand: string; domain: string }[] }`, and de-duplicating hosts before calling the feed (a host listed under two brands is asked once, counted per row).
- `GscCoveragePanel` (async server component): props `{ sites; fetchCoverage?: typeof fetchGscCoverageFromRR }`; same rendering and degradations as TB T5 (`Search Console: N of M sites found`, not-found list grouped by brand, managed-in-Ranking-Reports line for 409 states, message for errors, never throws); chunks requests into groups of at most 100 hosts.
- Users page: after the user table (and also when the profile read errored, but only for admins; the page already requires admin through `requireAdminOnlyPage`), render the panel with `await listActiveBpSites()`; a failure reading sites shows one muted line, not a crash.

- [ ] **Step 1: Failing tests:** `coverage.test.ts`: summarize counts found/total/missing and de-duplicates the feed request; `listActiveBpSites` applies the BP and active filters and drops a url that is not a hostname (supabase double). Panel tests: the TB T5 list adapted (grouped by brand; more than 100 hosts split into two calls; sites read failure is a muted line).
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5: Final UK gate:** `npx tsc --noEmit`, `npx eslint .`, `npx vitest run --exclude "**/*.localdb.test.ts"`, `npx next build --webpack` (with the loadEnvFile pattern if env is missing). All must pass; report any failure before committing.
- [ ] **Step 6: Commit** `git add src/lib/gsc/coverage.ts src/lib/gsc/__tests__/coverage.test.ts "src/app/(dashboard)/users/GscCoveragePanel.tsx" "src/app/(dashboard)/users/__tests__/GscCoveragePanel.test.tsx" "src/app/(dashboard)/users/page.tsx"` (plus any edited users test) then `git commit -m "feat(users): Search Console coverage panel for every brand's active BP sites"`

---

# PART V: Verification and release notes (checklist; no code, no pushing)

### Task V1: Browser checks with stubbed feed answers

For each app (TB worktree, then UK worktree), start the dev server in that worktree (`npm run dev`; a free port, with the app's real `.env.local` copied by the user's instruction, not committed), sign in with a seeded account, and drive it with Playwright. Do not call RR or Google: stub the app's own route in the browser with `page.route('**/api/gsc/keywords*', route => route.fulfill({ json: <state> }))`. Block every non-GET to Supabase with `page.route(/supabase\.co/, r => r.request().method() === 'GET' ? r.continue() : r.abort())` so nothing is written to the user's database. For a quick regression of the original board, load `/ranking` (TB) or `/<brand>/ranking` (UK) with no `view` param first and confirm it still renders.

- [ ] Stub states to run through on `?view=google`: (1) `ready` with a few hundred rows across AU/CA/NZ/IE/NO/GB/DE and tracked keywords among them (TB markets CA, NZ, IE, NO; UK single GB column); (2) `ready` with `property: null`; (3) `not_connected`; (4) `reconnect`; (5) `error` with the unavailable copy; (6) a 7-second delayed answer to see the loading text and the stale-answer behaviour while switching site quickly.
- [ ] Check per state: tab bar shows exactly "Rankings (Ahrefs)" and "Real keywords (Google)"; the active tab is marked; "Google data up to <date>"; the matrix looks like RR's (purple MAIN header then grey, yellow, green, magenta; blue date band; green totals column); `A <pos>`/`A NR` line on tracked rows and the NR wording (TB "Not in the first ~20" for weeks from 2026-11-09, UK-wide wording per `unrankedFor`); band "Also ranking on Google · not tracked · N"; "Other countries · not tracked" with the Countries dropdown and sortable headers; "Avg position" tooltip; Page 1 only; search; Show more (200 steps). No Connect button anywhere. Switching site or period updates the URL (`site`/`days`, `gsite` on TB) and reload restores it. Dark mode if the app has it. Mobile width: no horizontal page scroll (matrix scrolls inside its box).
- [ ] TB: switching back to "Rankings (Ahrefs)" restores the board with the chosen `?site=`. UK: `?location=<city>` on the rankings view is unaffected, and the Google view's "A" line is UK-wide even when a city is in the URL.
- [ ] `/users` as admin: stub the server side by pointing `RR_GSC_FEED_URL` at a tiny local stub server started by the verifier (a 10-line `node:http` script in the scratchpad returning the coverage JSON, 409, a 500 and a hang) and check: "N of M sites found" with names of the not-found ones; the muted line for 409 and for an unreachable RR; the page never errors. As a non-admin the page redirects as before.
- [ ] Record what was and was not exercised. Anything unverified is reported as unverified.

### Task V2: Final local state report

- [ ] Each repo: `git status -sb` clean apart from the allowed noise (RR `supabase/.temp/cli-latest`), `git log --oneline origin/<base>..HEAD` shows the task commits, final gates re-run from a clean shell and pasted as evidence. Remove no worktree. Report the kit tarball path and confirm the apps were verified against it.

### Release checklist (NOT part of execution; each item needs the user's explicit OK and happens in this order, from the spec's roll-out)

1. **RR:** push `feat/gsc-feed`, open the PR (Leo merges). After merge: in RR's Vercel set `GSC_FEED_SECRETS=trybet:<secret>,uksites:<secret>` (two different secrets of at least 32 characters, generated by the user), redeploy, confirm 10 functions, call the feed once with `curl` and `$SECRET` from the shell (no value in logs).
2. **Kit:** push `feat/google-tab`, PR, merge, then publish 0.6.0 the way the kit does it (tag `v0.6.0` triggers `.github/workflows/publish.yml`: build, smoke, typecheck, test, `npm publish`). Confirm the version on GitHub Packages.
3. **Apps:** in each app worktree run `NODE_AUTH_TOKEN="$(cat ~/.npm-packages-token)" npm install @optinet-solutions-sandbx/dashboard-ui@^0.6.0` so the lock file matches the registry (TB `^0.5.0` and UK `^0.5.1` do not accept 0.6.0 under caret rules for 0.x, so `package.json` must say `^0.6.0`), re-run the app gate, commit `package.json` and `package-lock.json` as `chore: dashboard-ui ^0.6.0`, push, PR.
4. **Vercel envs:** in each app's Vercel project set `RR_GSC_FEED_URL` (RR's production origin, `https://ranking-reports-alpha.vercel.app` unless the user says otherwise) and `RR_GSC_FEED_SECRET` (that app's entry value from RR), before or with the merge. The user has Vercel access: give them the exact variable names, not values.
5. **Merge** TB and UK PRs on the user's OK; check the deployed `/ranking?view=google` and `/users` panel in each; report any not-found site to Ramiel (the panels name them).
6. **Rollback levers:** remove an app's entry from RR's `GSC_FEED_SECRETS` (that app's tab then shows its operator error, rest of the app unaffected); revert the app PR; RR's `gsc-keywords` is unchanged in behaviour.
