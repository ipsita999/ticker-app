// GET /api/live?symbols=AAPL,MSFT,NVDA
// Prices for the symbols currently on screen, fetched server-side and cached
// at the edge. This is the fallback when the WebSocket isn't available:
// it works for every visitor at once and keeps the Finnhub key private.

const MAX_SYMBOLS = 40;

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const raw = String(req.query?.symbols ?? '');
  const symbols = raw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z.]{1,10}$/.test(s))
    .slice(0, MAX_SYMBOLS);

  if (symbols.length === 0) {
    return res.status(400).json({ error: 'No valid symbols' });
  }

  try {
    const key = process.env.FINNHUB_KEY;

    // All quotes at once: ~30 requests finish in well under a second
    const results = await Promise.all(
      symbols.map(async (symbol) => {
        try {
          const r = await fetch(`https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${key}`);
          if (!r.ok) return null;
          const q = await r.json();
          if (q.c == null || q.c === 0) return null;
          return [symbol, q.c] as const;
        } catch {
          return null;   // one bad symbol shouldn't lose the whole batch
        }
      })
    );

    const prices: Record<string, number> = {};
    for (const entry of results) {
      if (entry) prices[entry[0]] = entry[1];
    }

    // The edge serves this cached copy to everyone for a minute, so 100 visitors
    // cost the same as 1. stale-while-revalidate: nobody waits for the refresh.
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
    return res.status(200).json({ prices, asOf: new Date().toISOString() });
  } catch (err) {
    console.error('Live error:', err);
    return res.status(500).json({ error: 'Could not load prices' });
  }
}