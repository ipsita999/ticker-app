import { useEffect, useMemo, useRef, useDeferredValue, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useSymbols } from '../hooks/useSymbols';
import { useDebounced } from '../hooks/useDebounced';
import { useUrlState } from '../hooks/useUrlState';
import { callInterpret } from '../lib/callInterpret';
import stocksData from '../data/stocks.json';
import { applyFilter } from '../lib/applyFilter';
import { rankStocks } from '../lib/rankStocks';
import { describeResults, describeRank, describeLookup, describeCategory, cleanName } from '../lib/describeResults';
import { fetchLiveStock } from '../lib/fetchLiveStock';
import { Movers } from './Movers';
import { useLiveTrades } from '../hooks/useLiveTrades';
import type { StockSymbol, Stock, AskRequest } from '../types';
import { liveQuote } from '../lib/live';
import { LivePrice } from './LivePrice';
import { StockPanel } from './StockPanel';
import { EXAMPLE_CHIPS } from '../lib/exampleQueries';

const WATCHLIST = [
    'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'NFLX',
    'AMD', 'INTC', 'DIS', 'SBUX', 'NKE', 'JPM', 'V', 'WMT',
    'KO', 'PEP', 'MCD', 'BA', 'UBER', 'ABNB', 'PLTR', 'COIN',
];

const STOCKS = stocksData as Stock[];
const STOCK_BY_SYMBOL = new Map(STOCKS.map((s) => [s.symbol, s]));

// Today's biggest moves each way, computed once from the dataset (no API calls).
// The filters keep a gainer from showing up under Losers on a day when almost everything is up.
const GAINERS = rankStocks(STOCKS, { metric: 'changePercent', direction: 'up', limit: 5 })
    .filter((s) => s.changePercent > 0);
const LOSERS = rankStocks(STOCKS, { metric: 'changePercent', direction: 'down', limit: 5 })
    .filter((s) => s.changePercent < 0);
// The only symbols we stream live: one socket, ten tickers
// Stream the symbols that are actually on screen: movers + watchlist
const LIVE_SYMBOLS = [...new Set([...GAINERS.map((s) => s.symbol), ...LOSERS.map((s) => s.symbol), ...WATCHLIST])];
// "Prices as of Sep 18, 11:05 PM": the newest timestamp in the dataset
const newest = Math.max(...STOCKS.map((s) => Date.parse(s.lastUpdated) || 0));
const AS_OF = newest > 0
    ? new Date(newest).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : '';

const ROW_HEIGHT = 56;
const MAX_LIST_HEIGHT = 560;

const TRY_THESE =
    'Try “tech stocks that are down”, “top 5 energy stocks”, or “tell me about Nike”.';
const NO_ADVICE = "I can't give investment advice or predictions.";

// One row shape for every list: search results, watchlist, or answer results
type Row = { symbol: string; name: string; stock?: Stock };

// The app's reply to a question: a sentence plus the stocks it refers to
type Answer = { text: string; stocks: Stock[]; followUp?: string };

function toRow(symbol: string, fallbackName: string): Row {
    const stock = STOCK_BY_SYMBOL.get(symbol);
    // Tracked stocks have a proper name from the company profile;
    // anything else keeps the raw uppercase name from the listings file
    return { symbol, name: stock ? cleanName(stock.name) : fallbackName, stock };
}

export function SymbolTable({ asked }: { asked: AskRequest | null }) {
    const state = useSymbols();
    const [urlState, setUrlState] = useUrlState({ q: '' });
    const query = urlState.q;
    const parentRef = useRef<HTMLDivElement>(null);
    const debouncedQuery = useDebounced(query, 300);
    const deferredQuery = useDeferredValue(debouncedQuery);
    const [answer, setAnswer] = useState<Answer | null>(null);
    const [interpreting, setInterpreting] = useState(false);
    const [selected, setSelected] = useState<string | null>(null);
    const [explanation, setExplanation] = useState('');
    const [explaining, setExplaining] = useState(false);

    const symbols = state.status === 'success' ? state.data : [];
    const live = useLiveTrades(LIVE_SYMBOLS);

    const filtered = useMemo((): Row[] => {
        // An answered question wins: show the stocks the answer refers to
        if (answer) {
            return answer.stocks.map((s) => ({ symbol: s.symbol, name: s.name, stock: s }));
        }

        const q = deferredQuery.trim().toLowerCase();

        // Empty search → watchlist, in the order we defined
        if (q === '') {
            return WATCHLIST
                .map((ticker) => symbols.find((s) => s.symbol === ticker))
                .filter((s): s is StockSymbol => s !== undefined)
                .map((s) => toRow(s.symbol, s.description));
        }

        // Otherwise search the full universe, ranked by match quality
        const scored = symbols
            .map((s) => {
                const sym = s.symbol.toLowerCase();
                const name = s.description.toLowerCase();
                let score = -1;
                if (sym === q) score = 0;
                else if (sym.startsWith(q)) score = 1;
                else if (sym.includes(q)) score = 2;
                else if (name.startsWith(q)) score = 3;
                else if (name.includes(q)) score = 4;

                // Boost well-known companies so the obvious pick floats up
                if (score >= 0 && WATCHLIST.includes(s.symbol)) {
                    score -= 0.5;
                }
                return { s, score };
            })
            .filter((x) => x.score >= 0)
            .sort((a, b) => a.score - b.score);

        return scored.map((x) => toRow(x.s.symbol, x.s.description));
    }, [symbols, deferredQuery, answer]);

    const virtualizer = useVirtualizer({
        count: filtered.length,
        getScrollElement: () => parentRef.current,
        estimateSize: () => ROW_HEIGHT,
        overscan: 8,
    });

    // A question clicked in the sidebar: put it in the box and ask it.
    // `asked` gets a new id on every click, so this runs even for a repeat question.
    useEffect(() => {
        if (!asked) return;
        setUrlState({ q: asked.text });
        handleSubmit(asked.text);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [asked]);

    // One company: from the dataset if we track it, otherwise fetched on demand.
    // The model suggested the ticker, so we verify it exists before using it.
    async function answerLookup(symbol: string, prefix = '') {
        const lead = prefix ? `${prefix} ` : '';
        let stock: Stock | null = STOCK_BY_SYMBOL.get(symbol) ?? null;

        if (!stock) {
            const listed = symbols.find((s) => s.symbol === symbol);
            if (!listed) {
                setAnswer({ text: `${lead}I couldn't find a US stock with the ticker ${symbol}.`, stocks: [] });
                return;
            }
            stock = await fetchLiveStock(symbol, listed.description);
            if (!stock) {
                setAnswer({ text: `${lead}I found ${listed.description}, but couldn't load its price right now.`, stocks: [] });
                return;
            }
        }

        setAnswer({ text: lead + describeLookup(stock), stocks: [stock] });
        explainSymbol(symbol); // open "Why X is moving" automatically
    }

    // The model names the companies; we verify every ticker before trusting it
    async function answerCategory(label: string, note: string | undefined, tickers: string[]) {
        const wanted = tickers.slice(0, 6);   // cap the API calls

        // All lookups run at once rather than one after another
        const resolved = await Promise.all(
            wanted.map(async (symbol) => {
                const tracked = STOCK_BY_SYMBOL.get(symbol);
                if (tracked) return tracked;
                const listed = symbols.find((s) => s.symbol === symbol);
                if (!listed) return null;     // the model invented a ticker: drop it
                return fetchLiveStock(symbol, listed.description);
            })
        );

        const stocks = resolved
            .filter((s): s is Stock => s !== null)
            .sort((a, b) => b.changePercent - a.changePercent);

        setAnswer({ text: describeCategory(label, note, stocks), stocks });
    }

    // `text` is passed when the question comes from the sidebar,
    // because the query state hasn't updated yet at that moment
    async function handleSubmit(text?: string) {
        const q = (text ?? query).trim();
        if (!q) return;
        setInterpreting(true);
        setAnswer(null);
        setSelected(null);

        const result = await callInterpret(q);
        if (!result.ok) {
            setInterpreting(false);
            setAnswer({ text: `I didn't quite catch that. ${TRY_THESE}`, stocks: [] });
            return;
        }

        // The model classified the question; deterministic code answers it
        const intent = result.intent;
                console.log('intent:', intent);

        switch (intent.intent) {
            case 'filter': {
                const stocks = applyFilter(STOCKS, intent);
                setAnswer({ text: describeResults(intent, stocks, STOCKS.length), stocks });
                break;
            }
            case 'rank': {
                const stocks = rankStocks(STOCKS, intent);
                setAnswer({ text: describeRank(intent, stocks), stocks });
                break;
            }
            case 'lookup':
                await answerLookup(intent.symbol);
                break;
            case 'knowledge':
                setAnswer({ text: intent.answer, stocks: [], followUp: intent.followUp });
                break;
            case 'category':
                await answerCategory(intent.label, intent.note, intent.symbols);
                break;
            case 'refuse':
                if (intent.symbol) {
                    await answerLookup(intent.symbol, `${NO_ADVICE} Here's how it's doing today instead.`);
                } else {
                    setAnswer({ text: `${NO_ADVICE} ${TRY_THESE}`, stocks: [] });
                }
                break;
            case 'unsupported':
                setAnswer({
                    text: `I can answer questions about how stocks and sectors are doing today. ${TRY_THESE}`,
                    stocks: [],
                });
                break;
        }
        setInterpreting(false);
    }

    async function explainSymbol(symbol: string) {
        setSelected(symbol);
        setExplanation('');
        setExplaining(true);
        try {
            const res = await fetch('/api/explain', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ symbol }),
            });
            if (!res.body) throw new Error('No stream');

            const reader = res.body.getReader();
            const decoder = new TextDecoder();

            // Read chunks as they arrive, appending each to state
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                const chunk = decoder.decode(value);
                setExplanation((prev) => prev + chunk);
            }
        } catch {
            setExplanation('Could not load explanation.');
        } finally {
            setExplaining(false);
        }
    }

    function clearAll() {
        setAnswer(null);
        setSelected(null);
        setUrlState({ q: '' });
    }

    // Ask a question as if the user typed it
    function ask(text: string) {
        setUrlState({ q: text });
        handleSubmit(text);
    }

    if (state.status === 'loading') return <main className="content"><p className="thinking">Loading…</p></main>;
    if (state.status === 'error') return <main className="content"><p className="thinking">{state.message}</p></main>;

    // The empty landing screen: no question asked, nothing typed
    const onLanding = !answer && query.trim() === '';
    const listHeight = Math.min(filtered.length * ROW_HEIGHT, MAX_LIST_HEIGHT);
    const showFade = filtered.length * ROW_HEIGHT > MAX_LIST_HEIGHT;

    // The stock whose panel is open: tracked, or fetched by the current answer
    const selectedStock = selected
        ? STOCK_BY_SYMBOL.get(selected)
        ?? answer?.stocks.find((s) => s.symbol === selected)
        ?? null
        : null;
    const selectedQuote = selectedStock
        ? { ...selectedStock, ...liveQuote(selectedStock, live.prices[selected!]) }
        : null;

    return (
        <>
            <main className="content">
                <div className="content-head">
                    <h1 className="content-h1">Ask the market a question.</h1>
                    <p className="content-sub">Plain English. No filters to learn.</p>
                </div>

                <div className="ask-bar">
                    <svg className="ask-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
                        <line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                    <label htmlFor="ask" className="sr-only">Ask a question or search for a stock</label>
                    <input
                        id="ask"
                        type="text"
                        className="ask-input"
                        placeholder="Which tech stocks fell today?"
                        value={query}
                        onChange={(e) => {
                            // Typing again goes back to normal search
                            setUrlState({ q: e.target.value });
                            setAnswer(null);
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSubmit();
                        }}
                    />
                    <button type="button" className="ask-button" onClick={() => handleSubmit()}>
                        Ask
                    </button>
                </div>
                {onLanding && (
                    <div className="mobile-examples">
                        {EXAMPLE_CHIPS.map((c) => (
                            <button key={c.query} type="button" className="mobile-chip" onClick={() => ask(c.query)}>
                                {c.label}
                            </button>
                        ))}
                    </div>
                )}

                {interpreting && <p className="thinking">Thinking…</p>}

                {answer && (
                    <div className="answer">
                        <div className="answer-body">
                            <p className="answer-text" aria-live="polite" key={answer.text}>{answer.text}</p>
                            {answer.followUp && (
                                <button type="button" className="follow-up" onClick={() => ask(answer.followUp!)}>
                                    {answer.followUp}
                                </button>
                            )}
                        </div>
                        <button type="button" className="text-btn" onClick={clearAll}>Clear</button>
                    </div>
                )}



                {onLanding && (
                    <Movers gainers={GAINERS} losers={LOSERS} asOf={AS_OF} live={live} onSelect={explainSymbol} />
                )}

                <section className="section">
                    {onLanding && (
                        <div className="section-head">
                            <h2 className="section-title">Watchlist</h2>
                            <span className="section-meta">Click any stock to see why it's moving</span>
                        </div>
                    )}
                    {!answer && !onLanding && !interpreting && filtered.length > 0 && (
                        <p className="results-count">
                            {`${filtered.length.toLocaleString()} ${filtered.length === 1 ? 'result' : 'results'}`}
                        </p>
                    )}

                    {filtered.length > 0 && (
                        <div className="list-wrap">
                            <div
                                ref={parentRef}
                                className="symbol-list"
                                role="list"
                                aria-label="Stocks"
                                style={{ height: listHeight }}
                            >
                                <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
                                    {virtualizer.getVirtualItems().map((virtualRow) => {
                                        const s = filtered[virtualRow.index];
                                        const quote = s.stock ? liveQuote(s.stock, live.prices[s.symbol]) : null;

                                        return (
                                            <div
                                                key={s.symbol}
                                                role="listitem"
                                                aria-setsize={filtered.length}
                                                aria-posinset={virtualRow.index + 1}
                                                style={{
                                                    position: 'absolute',
                                                    top: 0,
                                                    left: 0,
                                                    width: '100%',
                                                    height: virtualRow.size,
                                                    transform: `translateY(${virtualRow.start}px)`,
                                                }}
                                            >
                                                <button
                                                    type="button"
                                                    className={s.symbol === selected ? 'symbol-row symbol-row-selected' : 'symbol-row'}
                                                    onClick={() => explainSymbol(s.symbol)}
                                                >
                                                    <span className="symbol-ticker">{s.symbol}</span>
                                                    <span className="symbol-name">{s.name}</span>
                                                    {quote && <LivePrice price={quote.price} changePercent={quote.changePercent} />}
                                                    <svg className="symbol-chev" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                                                        <polyline points="6,3 11,8 6,13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                                                    </svg>
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                            {showFade && <div className="list-fade" aria-hidden="true" />}
                        </div>
                    )}
                </section>
                <p className="content-disclaimer">Informational only. Not investment advice.</p>
            </main>
            {selected && (
                <StockPanel
                    symbol={selected}
                    stock={selectedQuote}
                    explanation={explanation}
                    explaining={explaining}
                    onClose={() => setSelected(null)}
                />
            )}
        </>
    );
}