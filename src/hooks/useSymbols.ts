import {useEffect, useState} from 'react';
import type { StockSymbol } from '../types';

type SymbolsState = 
| {status: 'loading' }
| {status: 'error'; message: string }
| {status: 'success'; data: StockSymbol[] }

export function useSymbols(): SymbolsState {
    const [state, setState] = useState<SymbolsState>({ status: 'loading'});

    useEffect(() => {
        const controller = new AbortController();

        async function load() {
            try {
                const key = import.meta.env.VITE_FINNHUB_KEY;
                const res = await fetch(
                    `/finnhub/api/v1/stock/symbol?exchange=US&token=${key}`,
                    {signal: controller.signal }
                );
                if (!res.ok) throw new Error(`Request failed: ${res.status}`);

                const data: StockSymbol[] = await res.json();
                setState( { status: 'success', data: data});
            } catch (err) {
                if (err instanceof Error && err.name === 'AbortError') return;
                setState({ status: 'error', message: " could not load symbols"})
            }
        }
        load();

        return () => controller.abort();
    }, []);

    return state;

}