import type { Stock } from '../types';

// On-demand data for a stock outside the tracked dataset.
// Goes through our own API route, so the Finnhub key stays on the server.
export async function fetchLiveStock(symbol: string, fallbackName: string): Promise<Stock | null> {
  const url = `/api/quote?symbol=${encodeURIComponent(symbol)}`;

  try {
    const res = await fetch(url);

    if (!res.ok) {
      // 404 means no price data for that symbol; anything else is a real failure
      console.error(`fetchLiveStock: ${url} returned ${res.status}`);
      return null;
    }

    const data = await res.json();

    if (typeof data?.price !== 'number') {
      console.error('fetchLiveStock: response had no price', data);
      return null;
    }

    return {
      symbol: data.symbol ?? symbol,
      name: data.name || fallbackName,
      sector: data.sector ?? '',
      marketCap: data.marketCap ?? 0,
      price: data.price,
      changePercent: data.changePercent ?? 0,
      lastUpdated: data.lastUpdated ?? new Date().toISOString(),
    };
  } catch (err) {
    console.error('fetchLiveStock threw:', err);
    return null;
  }
}