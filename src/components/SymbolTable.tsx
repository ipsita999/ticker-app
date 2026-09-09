import { useMemo, useRef, useDeferredValue } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useSymbols } from '../hooks/useSymbols';
import { useDebounced } from '../hooks/useDebounced';
import { useUrlState } from '../hooks/useUrlState';



export function SymbolTable() { 
const state = useSymbols();
const [urlState, setUrlState] = useUrlState({ q: '' });
const query = urlState.q;    
const parentRef = useRef<HTMLDivElement>(null);


const debouncedQuery = useDebounced(query, 300);
const deferredQuery = useDeferredValue(debouncedQuery);

const symbols = state.status === 'success' ? state.data : [];

const filtered = useMemo(
    () => 
        symbols.filter((s) =>
        s.symbol.toLowerCase().includes(debouncedQuery.toLowerCase())
),
[symbols, deferredQuery]
);

const virtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 40,
    overscan: 8,
});

if (state.status === 'loading') return <div>Loading symbols...</div>;
if (state.status === 'error') return <div>{state.message}</div>;

return (
    <div>
        <input 
        type="text"
        placeholder='Search symbols..'
        value={query}
        onChange={(e) => setUrlState({ q: e.target.value })}
        />
        <p>{filtered.length} symbols</p>
        <div
            ref={parentRef}
            tabIndex={0}
            role="group"
            aria-label="Stock symbols, scrollable list"
            aria-rowcount={filtered.length}
            style={{ height: 600, overflow: 'auto' }}
        >
            <div
            style={{height: virtualizer.getTotalSize(),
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
                            style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: '100%',
                            height: virtualRow.size,
                            transform: `translateY(${virtualRow.start}px)`,
                            display: 'flex',
                            gap: '16px',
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

