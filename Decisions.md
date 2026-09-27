# Decisions Log — What's Ticking

A running record of technical decisions: what I chose, what I rejected, and why.
Doubles as the source for the README and as interview talking points.

---

## Project setup

**Vite over Create React App.** CRA is deprecated and slow; Vite is the modern
standard with fast dev startup and hot reload. TypeScript from the start so API
response shapes are enforced at compile time rather than discovered at runtime.

**ESLint over Oxlint.** Oxlint is faster, but ESLint is the industry standard,
has the React and accessibility plugin ecosystem, and is what teams actually use.
Learned the standard tool rather than the novel one.

**Prettier for formatting, ESLint for code quality.** Kept the two concerns
separate — Prettier owns formatting, ESLint owns correctness — which is the
modern convention and avoids the two fighting over the same rules.

---

## Data layer

**Two interfaces per API resource, not one.** `FinnhubQuote` describes exactly
what the vendor sends (cryptic single-letter keys like `c`, `dp`); `Quote`
describes what my app uses (`price`, `changePercent`). I translate between them at
the boundary. If Finnhub changes their format, I fix one mapping function instead
of every component. This is the anti-corruption layer pattern — don't let an
external system's decisions leak through the codebase.

**Modeled request state as a discriminated union, not separate booleans.**
`QuoteState` is `loading | error | success`, where only the success variant
carries `data` and only the error variant carries `message`. The alternative —
separate `data`/`loading`/`error` state — allows impossible combinations (loading
AND data AND error all set at once) and forces defensive null checks everywhere.
The union makes illegal states unrepresentable, and narrowing on `status` lets the
compiler guarantee `data` exists before I read it.

**Handled race conditions with AbortController.** Fast symbol switching could let
an older, slower response resolve after a newer one and overwrite it. Each fetch
gets an AbortController whose `abort()` runs in the effect cleanup, so switching
symbols cancels the stale request. Aborted requests throw, so I check for
`AbortError` and return quietly rather than showing a false error.

**Loading state is mandatory, not optional.** Even when the network is fast enough
that "Loading…" is invisible, the component still renders once before data arrives.
Without an explicit loading state that first render would try to read data that
isn't there yet and crash. The status field keeps the component alive through the
gap before data exists.

**Defensive guards against bad API data.** Finnhub returns nulls/zeros for symbols
it doesn't recognize (found this via an APPL vs AAPL typo). One bad field was
crashing the whole component tree because the crash happened during render, which
React can't catch in a try/catch. Added `== null` guards so a bad symbol degrades
to "No data" for that one card instead of white-screening the app. External data
is never assumed to be well-formed.

---

## Symbol list / CORS

**Vite dev proxy to work around a CORS + redirect problem.** Finnhub's
`/stock/symbol` endpoint redirects to `static2.finnhub.io`, a file host that
doesn't send CORS headers, so the browser blocked it. Fixed with a Vite dev proxy
using `followRedirects: true` so the redirect is followed server-side (server-to-
server calls aren't subject to CORS). NOTE: this is dev-only. Production will need
a serverless proxy (the same pattern planned for the LLM key in Phase 7).

**Pure functions live in `lib/`, separate from components.** `format.ts`,
`movers.ts` — no React, no state, same input → same output. This makes them
trivially unit-testable (Phase 6) with no mocking. Testability is a design
property, not a testing activity.

---

## Landing page

**Seeded the empty state with example queries + a movers grid.** Natural-language
interfaces have a discoverability problem: a blank search box tells the user
nothing about what's allowed. Four example queries (deliberately different shapes:
ranking, comparison, explanation, filter) teach the capability surface instantly,
and the movers grid makes the page useful with zero input. The example queries
double as the first cases in the Phase 9 eval set.

**KNOWN LIMITATION — movers grid renders in watchlist order, not sorted.** Each
QuoteCard fetches its own quote independently, so the parent doesn't have the
prices and can't sort by them. Sorting requires lifting the fetching up to the
parent. Deferred to a later refactor rather than hacked. (`movers.ts` sort
functions are written and correct; they just need the data in one place.)

**Copy arrays before sorting.** `.sort()` mutates in place. Sorting props/state
directly is a classic bug: you corrupt data another part of the app owns, and
React's identity check for re-renders sees the "same" array and can skip the
re-render, leaving the UI stale. Always `[...array].sort()`.

---

## Performance (Phase 3) — the big one

**Problem:** rendering ~30,956 US symbols in a searchable table. Baseline measured
with React Profiler before any optimization: ~259ms render per keystroke, whole
component re-rendering, 4 commits typing "aape". Window resize was also sluggish.

Diagnosed TWO separate problems from the symptoms:
- Typing lag → the filter recomputing on every render
- Slow window resize → the sheer number of DOM nodes (only virtualization fixes this)

**Fixes, applied one at a time and measured between:**

1. **Debounced the search input** (`useDebounced`, a generic `<T>` hook). Waits
   until typing stops before filtering, instead of firing on every keystroke.
   Debounce (wait until activity stops) vs throttle (fire at a fixed rate) — chose
   debounce because I only care about the final query.

2. **Memoized the filter with `useMemo`.** Caches the filtered result so it only
   recomputes when `symbols` or the query actually change, not on every unrelated
   render.

3. **Virtualized the list** (`@tanstack/react-virtual`). Only the ~20 visible rows
   exist in the DOM; an outer div sized to the full list height keeps the scrollbar
   honest, and rows are absolutely positioned with `transform: translateY()`
   (GPU-composited, skips layout recalc). This is what killed both the render time
   AND the resize lag.

4. **`useDeferredValue`** on the query. React 18 concurrent feature: keeps the
   input responsive (high priority) while the expensive filtered list catches up
   (low priority).

**Result: ~259ms → ~6.3ms per keystroke. Roughly 40x faster.** Before/after
profiler screenshots saved.

**Moved all hooks above the early returns.** The loading/error `if` returns were
sitting above `useMemo`/`useDebounced`, which is a Rules of Hooks violation —
hooks must run in the same order every render, but early returns skip them on
loading renders. Worked by luck until adding `useVirtualizer` would have broken it.
Fixed by running all hooks first with a safe `symbols = success ? data : []`
fallback, returns after.

## Phase 4 — URL as state

Moved the search query into the URL via a generic useUrlState hook so views are shareable and survive refresh. Used replaceState not pushState so the back button doesn't step through every keystroke, and lazy initial state so the URL is parsed once on mount rather than every render.

## Phase 5 — Accessibility.

Added <main> landmark, made the virtualized scroll container keyboard-focusable (tabIndex={0}, role="grid", aria-label), and used aria-rowcount/aria-rowindex so screen readers know the list is 30,997 items, not the ~20 in the DOM. Lighthouse 100, axe 0 issues. The hard part: virtualization and screen readers conflict because SR can only perceive what's in the DOM — ARIA declares the true structure separately.

## Phase 6 — Testing.

Vitest + React Testing Library. Unit-tested pure functions (format, movers) and a component (QuoteCard) with the fetch hook mocked via vi.mock. Query by visible text, not implementation. The mutation-guard test on sortByAbsoluteChange locks in the no-mutate contract. 10 tests, 3 files.

## Phase 7 — LLM natural-language filtering.

 Serverless function (api/interpret.ts) calls Claude Haiku to translate plain-English queries into structured filters. Cost controls: hard $5 provider cap, Haiku (cheapest), low max_tokens, input-length guard, submit-only (not per-keystroke). Output validated with Zod — strips markdown fences, JSON.parse in try/catch, safeParse against schema, falls back to manual search on any failure. Interpreted filter shown transparently as editable chips. KNOWN GAP: symbol dataset lacks sector/price fields, so filters interpret but don't yet execute — next step is richer market data.


## Phase 8 — Streaming "why it moved" explanations (RAG).

Serverless function (api/explain.ts) fetches the last 14 days of company news from
Finnhub server-side, passes the top 5 headlines + summaries to Claude Haiku as
context, and streams a 2–3 sentence plain-English explanation back with res.write.
Frontend reads the stream with res.body.getReader() + TextDecoder, appending chunks
to state, with a "Thinking…" state before the first chunk, a ▌ cursor while
streaming, and aria-live="polite" so screen readers announce it without interrupting.
No vector database — a handful of documents per symbol makes semantic search
overkill. Grounding works: when headlines didn't explain a move, the model said so
instead of inventing a reason. Bugs fixed: (1) the no-news path returned JSON while
the frontend read plain text, so raw {"text":...} appeared on screen — both paths
now return plain text; (2) the model added a stray markdown heading — prompt now
requires plain prose only. KNOWN GAPS: rows are clickable divs, not keyboard-
accessible yet; explanations aren't cached per symbol per day.

## Phase 8.5 — Design & visual polish. (IN PROGRESS — not complete)

Direction: amber editorial base with a rusty-mauve accent (#A65A5A light /
#D98C8C dark), Georgia serif headlines + Inter body, tabular numbers, rounded
corners, and ↑/↓ arrows paired with green/red so meaning never relies on color alone.
Design tokens live in theme.css with semantic names (--ink, --paper), and dark
mode comes from prefers-color-scheme, so components never know which theme is active.
Chose a sidebar layout over a split panel: a persistent branded rail plus a wide
content area that can hold charts, compare and alerts later; future tabs are
marked "soon" rather than faked. Watchlist prices: chose Option A (fetch ~24
watchlist quotes once, in parallel, into a lookup object) over Option B (fetch
quotes for visible virtualized rows) — simpler, and it avoids scroll thrash.
Gotchas: Vite's default index.css and #root styles fought the new tokens; CSS
was once edited in the wrong file.
DONE: tokens, sidebar, headline, rows (hover + chevron), explanation panel,
watchlist prices.
NOT DONE: search input + example chips styling, scroll fade, keyboard-accessible
rows with focus ring, loading/empty states, answer layouts for the new question
types, "Prices as of" label, responsive sidebar, contrast re-check.


## Phase 7.5 — "Ask the market": stock dataset + 4-layer assistant. (IN PROGRESS)

Why: Phase 7 interpreted "tech stocks down 5%" perfectly but returned 0 results —
the 31k-symbol list has only ticker + name, no sector or price, so there was
nothing to filter. The headline promises "ask the market a question," so without
real data the app had no use case.

Data strategy: stay on the Finnhub free tier (~60 calls/min) with a curated
universe instead of all 31k symbols — started with ~120 to prove it, target
~1000 (Russell 1000). Refresh at the rate data changes: sector once (never
changes), prices hourly during market hours, news on demand when a stock is
clicked (Phase 8). Niche stocks outside the set get fetched on demand (1–2 calls).
"Top N per sector" needs no extra fetching — it's filter + sort over the same data.
Rejected: enriching all 31k (~9 hours of calls), paid data (not needed for a
non-monetized portfolio project; FMP ~$19/mo is the option if that changes).

Enrichment script (scripts/build-stocks.mjs): calls profile2 (sector, market cap)
+ quote (price, % change) per stock. Crash-safe: saves every 50 stocks, resumes
by skipping saved symbols (idempotent), retries once with a 5s pause (handles
429 rate limits), writes to a .tmp file then renames so a crash can't corrupt
the output. Tickers are read from scripts/tickers.txt with an optional count
limit, so the list grows without touching code. Verified by killing a run
mid-way and confirming it resumed. Key read with node --env-file=.env so it
never appears in terminal history.

Finding: Finnhub labels are fine-grained industries, not broad sectors —
NVDA = Semiconductors, GOOGL/META = Media, AMZN = Retail, JPM = Banking vs
V/MA = Financial Services. So "tech stocks" must map to several labels. Plan:
a plain-English → Finnhub-labels mapping, with the valid labels given to the
LLM so it can't invent a sector the data doesn't have.

Production refresh: Vercel cron is daily-only on the Hobby plan, and a
~17-min refresh is too long for a serverless function. Chose GitHub Actions
(jobs can run up to 6h) on a weekday market-hours schedule. Split the data:
sectors.json bundled with the app (static), prices.json committed by the Action
to a separate `data` branch and fetched at runtime — no redeploys, clean main
history, and a "Prices as of…" label shows freshness. Rejected: committing to
main (hourly commits + redeploys), a hosted store like Vercel Blob (extra
service; revisit if outgrown).

Assistant built in 4 shippable layers: (1) broad sector/direction/threshold
questions + rankings from the dataset, with the LLM upgraded to an intent router
(filter, rank, lookup, knowledge, category, refuse, unsupported); (2) knowledge
questions ("what's a P/E ratio?") answered directly by the LLM; (3) niche
categories ("gold companies") — say honestly there's no such sector, LLM names
the companies, validate tickers, fetch real numbers; (4) multi-part questions.
Principle unchanged from Phase 7: the LLM classifies, deterministic code executes.
Never dead-end — when a question is too niche, say what can't be done and
suggest what can. Sequencing: Layers 1–2 → finish styling → deploy → Layers 3–4.

Security: found .env tracked in git and pushed to GitHub. Rotated both keys
(Anthropic + Finnhub), untracked it with git rm --cached, added .env to
.gitignore. Old keys remain in history but are revoked, so they're useless.

DONE: dataset approach, crash-safe script, resume test, first sector labels.
NOT DONE: full 120 run, sector mapping, rewiring the filter to stocks.json,
intent router, on-demand lookup, 1000-stock list, data split + GitHub Action,
Layers 2–4.

## Phase 7.5 — Layer 1: the intent router. (DONE)

Upgraded the LLM step from "return a filter object" to "classify the question":
filter, rank, lookup, knowledge, category, refuse, unsupported. Validated with a
Zod discriminatedUnion and handled with a switch, so TypeScript narrows each case
and adding an eighth intent later points at every place that needs handling.

Principle held: the model proposes, deterministic code disposes. Lookup tickers
are checked against the 31k-symbol list before anything is fetched; a stock in
the dataset is instant, one outside it is fetched on demand (quote + profile in
parallel with Promise.all). Answer sentences are generated in code from the same
results shown in the list, so the text can never disagree with the rows and costs
nothing extra. Rejected: having the LLM write the answers (a second call, and it
could contradict the data on screen).

Honest edge cases rather than confident ones: "even the best of them is down"
when a sector's top performer is negative; refusals still show the stock's real
numbers instead of dead-ending; unrecognised questions get example prompts rather
than "0 results".

Bugs found and fixed: the model returns {"direction": null} instead of omitting
the field, so the parser now treats null as missing; a field the prompt said to
omit was still required in the schema — caught by curling the raw output before
touching any code, which confirmed the model was right and the validation wrong.


## Phase 7.5 — Sector mapping over Finnhub industries. (DONE)

Finnhub returns ~44 fine-grained industry labels, not the 11 broad sectors people
think in. Built src/lib/sectors.ts grouping them, modeled on the standard
11-sector market classification so the grouping is defensible rather than
invented. `as const` plus `keyof typeof` makes the object the single source of
truth for the type; a reverse-lookup Map built once answers "which sector is
Semiconductors in?" instantly.

The test that earned its place: "covers every industry in stocks.json" checks the
mapping against the real data. Going from 120 to 1000 stocks brought in 12 new
labels (Airlines, Packaging, Auto Components, Marine…) and the test failed with
the exact list. Without it those stocks would have silently vanished from every
sector question.

Follow-up bug: "best semiconductor stocks" returned Palo Alto Networks and
CrowdStrike, because the router could only express broad sectors and mapped chips
to all of technology. Fixed by letting filter and rank accept an exact `industry`
as well as a `sector`, with the real Finnhub labels given to the model, so it can
only pick vocabulary that exists in the data.


## Phase 7.5 — Layer 2: knowledge questions. (DONE)

Added a `knowledge` intent: the model answers in the same router call rather than
a second request, 2–4 plain sentences, plus a follow-up question the app can
answer from data, rendered as a clickable button so answers never dead-end.

The rule that matters: explain concepts, never state live facts. The model's
knowledge is frozen at training time, so prices, ratios and recent news are
forbidden outright — the app has real ones. Slower-moving facts (executives,
company structure) may be stated but must be framed as possibly outdated, and it
must not state a specific cutoff date, because models are unreliable about their
own. Tested with "what's Apple's P/E?" (explains P/E, invents no number) and
"who's the CEO of Nvidia?" (frames it honestly rather than risking a stale name).

Tradeoff: prose inside JSON can occasionally break the format; Zod rejects it and
the user gets the nudge instead of an error.


## Phase 7.5 — Layer 3: niche categories. (DONE)

"How are gold companies doing?" has no sector to match, so the model contributes
what the data lacks: it recognises the group, names the largest US-listed
companies in it, and adds an honest note that this isn't a sector in the data.
Every ticker it returns is verified against the symbol list before being fetched,
and the lookups run in parallel.

Known limitation found in testing: verifying that a ticker *exists* is not the
same as verifying it's the *right company*. The model suggested GOLD for gold
miners — Barrick's former ticker, since reassigned to an unrelated company — and
validation passed because the symbol is real and trading. A stronger check would
have the model state the industry it expects for the category and drop results
whose actual industry doesn't match.


## Phase 7.5 — Evals for the router. (DONE)

Built scripts/eval-router.mjs: 42 questions with expected classifications,
partial-matched so optional fields don't break cases, grouped by intent so
failures point at a weak area rather than a number.

Baseline 74%. The failures clustered, which pointed at causes: the sector list in
the prompt had been damaged in an edit so the model only ever saw 4 of 11 valid
sectors, and the industry vocabulary was missing entirely. Fixing both, plus
few-shot examples, took it to 90%, then 93%.

The last three "failures" were wrong expectations, not model errors: it chose
industry "Banking" over sector "financials" (more precise), and answered "what's
dragging the market down" as a knowledge question while admitting it lacks
current data. Corrected the tests, not the prompt. An eval you can edit when it
disagrees with you is only useful if you're strict about why: changed
expectations only where the answer was better for the user, fixed the prompt
where it wasn't.


## Phase 7.5 — 1000-stock dataset. (DONE)

Universe taken from the Russell 1000 via a published ETF holdings file, extracted
by scripts/extract-tickers.mjs: skips the fund preamble by finding the header row
rather than counting lines, keeps only Equity rows (dropping cash and
derivatives), converts "BRK B" to "BRK.B", and drops duplicate share classes so
one company appears once. Ordered biggest first, so an interrupted run has
already saved the companies that matter.

Real-world data changes surfaced as skipped symbols rather than crashes: SQ → XYZ
(Block's ticker change), MMC → MRSH (Marsh McLennan's rebrand), and HOLX, which
stopped quoting after being taken private and was removed from the dataset.

Split the scripts by cadence: build-stocks fetches sectors once, refresh-prices
updates only prices and resumes by timestamp rather than by presence, because a
refresh must revisit stocks a build would skip.


## Phase 7.5 — Recording our own price history. (DONE)

Finnhub moved historical candles to paid tiers, so charts have no free data
source. Rather than add a dependency, refresh-prices now appends each day's close
to history.json from data it already fetches: one entry per stock per day, stored
as [date, close] pairs rather than objects to keep the file small, capped at 400
trading days. Re-running on the same day overwrites that day rather than adding a
second entry, and the date comes from the trade timestamp, not the run time.

Costs nothing extra and compounds daily. A one-time backfill from a second free
API (Twelve Data, 800 requests/day) would fill in the past if charts need it
sooner.


## Phase 8.6 — Live prices. (DONE)

Finnhub's WebSocket streams real-time US trades on the free tier, so the ~30
symbols on screen (movers + watchlist) tick live. Trades arrive many times a
second, so they're buffered in a ref — which never triggers a render — and
flushed to state once a second: the network rate no longer drives the render
rate. Cleanup unsubscribes, closes the socket and clears both timers, which
matters more than usual because Finnhub allows one connection per key and a
leaked socket would block the next one.

liveQuote derives yesterday's close from the stored snapshot (price ÷ (1 + pct/100))
so a live price can be measured against it, including flipping a gain into a loss
mid-day. Pure and unit-tested.

The constraint: the socket needs its token in the URL, so a key must be public,
and only one viewer can stream at a time. Considered a second free account for an
isolated streaming key, but that works around a plan limit and the free tier is
personal-use only, so kept one key behind a separate variable name
(VITE_FINNHUB_STREAM_KEY) and added a fallback instead: api/live fetches the same
symbols server-side and is cached at the edge for 60 seconds, so 1 visitor and
500 cost the same. First viewer streams, everyone else refreshes each minute,
nobody sees a broken page. Three states, three honest labels: "Live prices",
"Prices update every minute", "Prices as of…".

The real fix is a server holding the single socket and fanning out to viewers,
which removes the public key entirely. That needs an always-on process, so I'd
add it alongside alerts rather than for live prices alone. The transport sits
behind a hook returning { prices, status }, so swapping it is one file.


## Phase 9 — Server routes before deploy. (DONE)

The Vite dev proxy only exists locally, so search would have been broken in
production. Added api/symbols and api/quote using the server-side key, which also
took the last Finnhub key out of the browser bundle. Both set Cache-Control with
s-maxage so Vercel's CDN serves repeat visitors without the function running or
Finnhub being called — edge caching is what makes a free tier survive traffic.
api/symbols also trims the response to the two fields the app uses, halving the
payload across 31k rows.

Deleted dead code found on the way: Landing, QuoteCard and useQuote were
unreachable since the landing page merged into the watchlist. Unused modules
never ship, so it wasn't a security issue, but a reader browsing the repo would
have seen a hook with an exposed key and no way to know it was unreachable.

npm run build caught eight type errors the dev server tolerated, because dev uses
esbuild (which strips types without checking them) while the build runs tsc.


## Phase 8.5 — Design, continued. (DONE)

Replaced the "soon" tabs with clickable example questions: a Biggest Movers tab
would only have duplicated a question the app already answers, so it became a
prompt instead. Cutting a feature that the natural-language input already covered
was the right call; placeholder tabs on a live site read as unfinished.

Added "Today's biggest tickers" (gainers and losers side by side) computed from
the dataset with no extra API calls. Moved the explanation from the top of the
page into a side panel next to the list, so it sits beside the row that opened it
and the list never jumps; the panel is also where a price chart will go. Rows
became real buttons inside list items with aria-setsize/aria-posinset, which
keeps the virtualization accessibility story and fixes the keyboard gap from
Phase 8. Escape closes the panel and focus moves into it on open.

Capped the layout width so the app doesn't stretch on large screens, widened the
rail to 320px, and darkened the secondary text token to meet contrast on both
backgrounds. Answers fade and rise in (280ms), keyed on the answer text so the
animation replays per answer, with prefers-reduced-motion respected.

NOT DONE: loading skeleton, phone layout pass, Lighthouse/axe re-run after the
row and layout changes.

## Open TODOs / deferred

- **Scroll affordance:** the virtualized list is scrollable but gives no visual cue
  that it scrolls. Add a bottom fade/scroll-shadow, sticky column headers, or a
  container border in the styling pass. (Discoverability issue, same category as
  the empty-search example chips.)
- **Movers grid sorting** — needs quotes lifted to the parent (see above).
- **Production data proxy** — dev proxy won't work when deployed; needs a
  serverless function for the Finnhub calls.
- **Phases remaining:** 4 URL-as-state, 5 accessibility, 6 testing, 7 NL/LLM
  filtering, 8 streaming explanations, 9 evals + README + deploy.

---

## Product notes

- Labeled clearly as informational, not investment advice.
- Named "What's Ticking" — conversational, puns on "ticker," frames the app as
  answering a question rather than displaying data.