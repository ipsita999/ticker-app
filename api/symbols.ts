// GET /api/symbols
// The full list of US symbols, fetched server-side so the Finnhub key
// never reaches the browser. Replaces the Vite dev proxy, which only
// exists locally.

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Finnhub redirects this endpoint to a file host; fetch follows redirects,
    // and CORS doesn't apply server-to-server, which is why this has to live here
    const upstream = await fetch(
      `https://finnhub.io/api/v1/stock/symbol?exchange=US&token=${process.env.FINNHUB_KEY}`
    );
    if (!upstream.ok) throw new Error(`Finnhub returned ${upstream.status}`);

    const all = await upstream.json();
    if (!Array.isArray(all)) throw new Error('Unexpected response shape');

    // Keep only the two fields the app uses: ~31k rows, so this halves the payload
    const symbols = all
      .filter((s: any) => s.symbol && s.description)
      .map((s: any) => ({ symbol: s.symbol, description: s.description }));

    // The listings change rarely, so let Vercel's CDN serve this for a day.
    // stale-while-revalidate: keep serving the old copy while fetching a new one.
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json(symbols);
  } catch (err) {
    console.error('Symbols error:', err);
    return res.status(500).json({ error: 'Could not load symbols' });
  }
}