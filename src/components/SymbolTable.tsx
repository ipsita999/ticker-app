import { useMemo, useRef, useDeferredValue, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useSymbols } from '../hooks/useSymbols';
import { useDebounced } from '../hooks/useDebounced';
import { useUrlState } from '../hooks/useUrlState';
import { callInterpret } from '../lib/callInterpret';
import type { Filter } from '../lib/interpretQuery';
import type { StockSymbol } from '../types';

const WATCHLIST = [
    'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'NFLX',
    'AMD', 'INTC', 'DIS', 'SBUX', 'NKE', 'JPM', 'V', 'WMT',
    'KO', 'PEP', 'MCD', 'BA', 'UBER', 'ABNB', 'PLTR', 'COIN',
];



export function SymbolTable() {
    const state = useSymbols();
    const [urlState, setUrlState] = useUrlState({ q: '' });
    const query = urlState.q;
    const parentRef = useRef<HTMLDivElement>(null);
    const debouncedQuery = useDebounced(query, 300);
    const deferredQuery = useDeferredValue(debouncedQuery);
    const [interpreted, setInterpreted] = useState<Filter | null>(null);
    const [interpreting, setInterpreting] = useState(false);
    const [interpretError, setInterpretError] = useState(false);
    const [selected, setSelected] = useState<string | null>(null);
    const [explanation, setExplanation] = useState('');
    const [explaining, setExplaining] = useState(false);

    const symbols = state.status === 'success' ? state.data : [];

    const filtered = useMemo(() => {
        const q = deferredQuery.trim().toLowerCase();

        // Empty search → watchlist, in the order we defined
        if (q === '') {
            return WATCHLIST
                .map((ticker) => symbols.find((s) => s.symbol === ticker))
                .filter((s): s is StockSymbol => s !== undefined);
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

        return scored.map((x) => x.s);
    }, [symbols, deferredQuery]);


    const virtualizer = useVirtualizer({
        count: filtered.length,
        getScrollElement: () => parentRef.current,
        estimateSize: () => 40,
        overscan: 8,
    });

    async function handleSubmit() {
        const q = query.trim();
        if (!q) return;
        setInterpreting(true);
        setInterpretError(false);
        const result = await callInterpret(q);
        setInterpreting(false);
        if (result.ok) {
            setInterpreted(result.filter);
        } else {
            setInterpretError(true);
            setInterpreted(null);
        }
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
                onChange={(e) => setUrlState({ q: e.target.value })}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSubmit();
                }}
            />

            {interpreting && <p>Interpreting…</p>}

            {interpretError && (
                <p>Couldn't interpret that as a filter — showing text matches instead.</p>
            )}

            {interpreted && (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', margin: '8px 0' }}>
                    <span>Understood as</span>
                    {interpreted.sector && <span className="chip">sector: {interpreted.sector}</span>}
                    {interpreted.direction && <span className="chip">direction: {interpreted.direction}</span>}
                    {interpreted.threshold != null && <span className="chip">threshold: {interpreted.threshold}%</span>}
                    <button onClick={() => setInterpreted(null)}>clear</button>
                </div>
            )}
            {selected && (
                <div
                    style={{
                        border: '1px solid #ccc',
                        borderRadius: 8,
                        padding: 12,
                        margin: '12px 0',
                    }}
                >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>Why {selected} is moving</strong>
                        <button onClick={() => setSelected(null)}>close</button>
                    </div>
                    <p aria-live="polite" translate="no" style={{ marginTop: 8, lineHeight: 1.6 }}>
                        {explaining && explanation === '' ? 'Thinking…' : explanation}
                        {explaining && explanation !== '' && <span>▌</span>}
                    </p>
                </div>
            )}
            <p className="results-count">
                {query.trim() === ''
                    ? 'Watchlist'
                    : `${filtered.length.toLocaleString()} ${filtered.length === 1 ? 'result' : 'results'}`}
            </p>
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
                                <span style={{ width: 80 }}>{s.symbol}</span>
                                <span>{s.description}</span>
                            </div>
                        )
                    })}
                </div>
            </div>
        </div>
    )

}

