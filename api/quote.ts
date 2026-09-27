// GET /api/quote?symbol=WEN
// Price + company details for one stock outside the tracked dataset.
// Server-side so the Finnhub key stays private.

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const symbol = String(req.query?.symbol ?? '').toUpperCase();
  if (!/^[A-Z.]{1,10}$/.test(symbol)) {
    return res.status(400).json({ error: 'Invalid symbol' });
  }

  try {
    const key = process.env.FINNHUB_KEY;
    const base = 'https://finnhub.io/api/v1';

    // Both requests start at once rather than one after the other
    const [quoteRes, profileRes] = await Promise.all([
      fetch(`${base}/quote?symbol=${symbol}&token=${key}`),
      fetch(`${base}/stock/profile2?symbol=${symbol}&token=${key}`),
    ]);

    if (!quoteRes.ok) throw new Error(`Quote returned ${quoteRes.status}`);
    const q = await quoteRes.json();

    // No price means the symbol isn't trading (delisted, or taken private)
    if (q.c == null || q.c === 0) {
      return res.status(404).json({ error: 'No price data for that symbol' });
    }

    // The profile is a nice-to-have: a failure here shouldn't lose the price
    const profile = profileRes.ok ? await profileRes.json() : {};

    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    return res.status(200).json({
      symbol,
      name: profile.name || symbol,
      sector: profile.finnhubIndustry || '',
      marketCap: profile.marketCapitalization || 0,
      price: q.c,
      changePercent: q.dp ?? 0,
      lastUpdated: q.t ? new Date(q.t * 1000).toISOString() : new Date().toISOString(),
    });
  } catch (err) {
    console.error('Quote error:', err);
    return res.status(500).json({ error: 'Could not load quote' });
  }
}