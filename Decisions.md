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