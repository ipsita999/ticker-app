import type { Stock } from '../types';

// On-demand price for a stock outside the tracked dataset (1 API call).
// Returns null on any failure so the caller can show a friendly message.
export async function fetchLiveStock(symbol: string, name: string): Promise<Stock | null> {
  try {
    const key = import.meta.env.VITE_FINNHUB_KEY;
    const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${key}`);
    if (!res.ok) return null;
    const q = await res.json();
    if (q.c == null || q.c === 0) return null; // no data for this symbol
    return {
      symbol,
      name,
      sector: '',
      marketCap: 0,
      price: q.c,
      changePercent: q.dp ?? 0,
      lastUpdated: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}