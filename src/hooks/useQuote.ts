import {useEffect, useState} from "react";
import type {FinnhubQuote, Quote } from "../types";

type QuoteState = 
| { status: 'loading' }
| { status: 'error'; message: string }
| { status: 'success'; data: Quote };


export function useQuote(symbol: string): QuoteState {
    const [state, setState] = useState<QuoteState>({ status: 'loading'});

    useEffect(() => {
        const controller = new AbortController();
        setState({ status: 'loading' });

        async function load() {
            try {
                const key = import.meta.env.VITE_FINNHUB_KEY;
                const res = await fetch(
                    `https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${key}`,
                    {signal: controller.signal}
                );

                if (!res.ok) throw new Error(`Request failed: ${res.status}`);

                const raw: FinnhubQuote = await res.json();

                setState({
                    status: 'success',
                    data: {
                        symbol,
                        price: raw.c,
                        change: raw.d,
                        changePercent: raw.dp,
                    },
                });
            


            } catch (err) {
                if (err instanceof Error && err.name === 'AbortError') return;
                setState({ status: 'error', message: 'Could not load quote'});
            }
        }

        load();
        return () => controller.abort();
    }, [symbol]);

    return state;

}
