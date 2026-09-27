import type { Stock } from '../types';

// On-demand data for a stock outside the tracked dataset.
// Goes through our own API route, so the Finnhub key stays on the server.
export async function fetchLiveStock(symbol: string, fallbackName: string): Promise<Stock | null> {
  try {
    const res = await fetch(`/api/quote?symbol=${encodeURIComponent(symbol)}`);
    if (!res.ok) return null;

    const data = await res.json();
    return {
      symbol: data.symbol,
      name: data.name || fallbackName,
      sector: data.sector ?? '',
      marketCap: data.marketCap ?? 0,
      price: data.price,
      changePercent: data.changePercent ?? 0,
      lastUpdated: data.lastUpdated,
    };
  } catch {
    return null;
  }
}