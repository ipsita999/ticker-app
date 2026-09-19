import type { Stock } from '../types';

// On-demand data for a stock outside the tracked dataset (2 parallel API calls).
// Returns null on any failure so the caller can show a friendly message.
export async function fetchLiveStock(symbol: string, fallbackName: string): Promise<Stock | null> {
  try {
    const key = import.meta.env.VITE_FINNHUB_KEY;
    const base = 'https://finnhub.io/api/v1';

    const [quoteRes, profileRes] = await Promise.all([
      fetch(`${base}/quote?symbol=${symbol}&token=${key}`),
      fetch(`${base}/stock/profile2?symbol=${symbol}&token=${key}`),
    ]);
    if (!quoteRes.ok) return null;

    const q = await quoteRes.json();
    if (q.c == null || q.c === 0) return null; // no data for this symbol

    // The profile is a nice-to-have: if it fails, keep the fallback name
    const profile = profileRes.ok ? await profileRes.json() : {};

    return {
      symbol,
      name: profile.name || fallbackName,
      sector: profile.finnhubIndustry || '',
      marketCap: profile.marketCapitalization || 0,
      price: q.c,
      changePercent: q.dp ?? 0,
      lastUpdated: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}