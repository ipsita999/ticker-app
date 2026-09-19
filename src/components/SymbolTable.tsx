import { useMemo, useRef, useDeferredValue, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useSymbols } from '../hooks/useSymbols';
import { useDebounced } from '../hooks/useDebounced';
import { useUrlState } from '../hooks/useUrlState';
import { callInterpret } from '../lib/callInterpret';
import stocksData from '../data/stocks.json';
import { applyFilter } from '../lib/applyFilter';
import { rankStocks } from '../lib/rankStocks';
import { describeResults, describeRank, describeLookup } from '../lib/describeResults';
import { fetchLiveStock } from '../lib/fetchLiveStock';
import { formatPrice, isPositive } from '../lib/format';
import type { StockSymbol, Stock } from '../types';

const WATCHLIST = [
    'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'NFLX',
    'AMD', 'INTC', 'DIS', 'SBUX', 'NKE', 'JPM', 'V', 'WMT',
    'KO', 'PEP', 'MCD', 'BA', 'UBER', 'ABNB', 'PLTR', 'COIN',
];

const STOCKS = stocksData as Stock[];
const STOCK_BY_SYMBOL = new Map(STOCKS.map((s) => [s.symbol, s]));

const TRY_THESE =
    'Try “tech stocks that are down”, “top 5 energy stocks”, or “tell me about Nike”.';
const NO_ADVICE = "I can't give investment advice or predictions.";

// One row shape for every list: search results, watchlist, or answer results
type Row = { symbol: string; name: string; stock?: Stock };

// The app's reply to a question: a sentence plus the stocks it refers to
type Answer = { text: string; stocks: Stock[] };

function toRow(symbol: string, name: string): Row {
    return { symbol, name, stock: STOCK_BY_SYMBOL.get(symbol) };
}

export function SymbolTable() {
    const state = useSymbols();
    const [urlState, setUrlState] = useUrlState({ q: '' });
    const query = urlState.q;
    const parentRef = useRef<HTMLDivElement>(null);
    const debouncedQuery = useDebounced(query, 300);
    const deferredQuery = useDeferredValue(debouncedQuery);
    const [answer, setAnswer] = useState<Answer | null>(null);
    const [interpreting, setInterpreting] = useState(false);
    const [interpretError, setInterpretError] = useState(false);
    const [selected, setSelected] = useState<string | null>(null);
    const [explanation, setExplanation] = useState('');
    const [explaining, setExplaining] = useState(false);

    const symbols = state.status === 'success' ? state.data : [];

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
        estimateSize: () => 40,
        overscan: 8,
    });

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

    async function handleSubmit() {
        const q = query.trim();
        if (!q) return;
        setInterpreting(true);
        setInterpretError(false);
        setAnswer(null);
        setSelected(null);

        const result = await callInterpret(q);
        if (!result.ok) {
            setInterpreting(false);
            setInterpretError(true);
            return;
        }

        // The model classified the question; deterministic code answers it
        const intent = result.intent;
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

    if (state.status === 'loading') return <div>Loading symbols...</div>;
    if (state.status === 'error') return <div>{state.message}</div>;

    return (
        <div className="content">
            <h1 className="content-h1">Ask the market a question.</h1>
            <p className="content-sub">Plain English. No filters to learn.</p>
            <input
                type="text"
                className="search-input"
                placeholder="Ask a question, or search symbols…"
                value={query}
                onChange={(e) => {
                    // Typing again goes back to normal search
                    setUrlState({ q: e.target.value });
                    setAnswer(null);
                    setInterpretError(false);
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSubmit();
                }}
            />

            {interpreting && <p>Thinking…</p>}

            {interpretError && (
                <p>I couldn't answer that right now — showing text matches instead.</p>
            )}

            {answer && (
                <div className="answer">
                    <p className="answer-text" aria-live="polite">{answer.text}</p>
                    <button
                        className="text-btn"
                        onClick={() => {
                            setAnswer(null);
                            setSelected(null);
                            setUrlState({ q: '' });
                        }}
                    >
                        Clear
                    </button>
                </div>
            )}

            {selected && (
                <div className="explain-panel">
                    <div className="explain-head">
                        <strong>Why {selected} is moving</strong>
                        <button className="text-btn" onClick={() => setSelected(null)}>close</button>
                    </div>
                    <p aria-live="polite" translate="no" className="explain-body">
                        {explaining && explanation === '' ? 'Thinking…' : explanation}
                        {explaining && explanation !== '' && <span>▌</span>}
                    </p>
                </div>
            )}

            {!answer && (
                <p className="results-count">
                    {query.trim() === ''
                        ? 'Watchlist'
                        : `${filtered.length.toLocaleString()} ${filtered.length === 1 ? 'result' : 'results'}`}
                </p>
            )}

            <div
                ref={parentRef}
                tabIndex={0}
                role="group"
                aria-label="Stock symbols, scrollable list"
                aria-rowcount={filtered.length}
                style={{ height: 600, overflow: 'auto' }}
            >
                <div
                    style={{
                        height: virtualizer.getTotalSize(),
                        position: 'relative',
                    }}
                >
                    {virtualizer.getVirtualItems().map((virtualRow) => {
                        const s = filtered[virtualRow.index];
                        return (
                            <div
                                key={s.symbol}
                                role="row"
                                aria-rowindex={virtualRow.index + 1}
                                onClick={() => explainSymbol(s.symbol)}
                                className="symbol-row"
                                style={{
                                    position: 'absolute',
                                    top: 0,
                                    left: 0,
                                    width: '100%',
                                    height: virtualRow.size,
                                    transform: `translateY(${virtualRow.start}px)`,
                                }}
                            >
                                <span className="symbol-ticker">{s.symbol}</span>
                                <span className="symbol-name">{s.name}</span>
                                {s.stock && (
                                    <span className="symbol-quote num">
                                        <span className="symbol-price">{formatPrice(s.stock.price)}</span>
                                        <span className={isPositive(s.stock.changePercent) ? 'symbol-up' : 'symbol-down'}>
                                            <span aria-hidden="true">{isPositive(s.stock.changePercent) ? '↑' : '↓'}</span>{' '}
                                            {Math.abs(s.stock.changePercent).toFixed(2)}%
                                        </span>
                                    </span>
                                )}
                                <span className="symbol-chev">›</span>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}