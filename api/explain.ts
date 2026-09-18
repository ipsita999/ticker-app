import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic();

export default async function handler(req: any, res: any) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const { symbol } = req.body ?? {};

    // Guard: valid symbol only
    if (typeof symbol !== 'string' || !/^[A-Z.]{1,10}$/.test(symbol)) {
        return res.status(400).json({ error: 'Invalid symbol' });
    }

    try {
        // ── RETRIEVAL: fetch recent news for this symbol ──
        const to = new Date();
        const from = new Date();
        from.setDate(from.getDate() - 14); // last 14 days
        const fmt = (d: Date) => d.toISOString().slice(0, 10);

        const key = process.env.FINNHUB_KEY;
        const newsRes = await fetch(
            `https://finnhub.io/api/v1/company-news?symbol=${symbol}&from=${fmt(from)}&to=${fmt(to)}&token=${key}`
        );
        const news = await newsRes.json();

        // Take the top 5 headlines + summaries as context
        const headlines = (Array.isArray(news) ? news.slice(0, 5) : [])
            .map((a: any) => `- ${a.headline}: ${a.summary}`)
            .join('\n');

        if (!headlines) {
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.write(
                `We don't have recent news coverage for ${symbol} right now, so there's nothing to summarize. This is common for smaller or less-covered companies and funds.`
            );
            return res.end();
        }
        // ── STREAMING: ask Claude to explain, streaming the response ──
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('X-Accel-Buffering', 'no');   // ← add this: disable proxy buffering
res.setHeader('Cache-Control', 'no-cache, no-transform');  // ← and this

        const stream = await anthropic.messages.stream({
            model: 'claude-haiku-4-5-20251001',
            max_tokens: 300,
            system:
                'You explain recent stock movements in 2-3 plain sentences for a general audience. ' +
                'Base your explanation ONLY on the headlines provided. ' +
                'Write plain prose only — no markdown, no headings, no bullet points, no title. ' +
                'Do not start with the company name as a heading; just write the explanation directly. ' +
                'If the headlines do not explain a clear move, say what the recent news focus has been. ' +
                'No financial advice, no speculation beyond the headlines.',
            messages: [
                {
                    role: 'user',
                    content: `Recent news for ${symbol}:\n${headlines}\n\nBriefly explain what has been happening with ${symbol}.`,
                },
            ],
        });

        // Pipe each chunk of text to the browser as it arrives
        for await (const event of stream) {
            if (
                event.type === 'content_block_delta' &&
                event.delta.type === 'text_delta'
            ) {
                res.write(event.delta.text);
            }
        }

        res.end();
    } catch (err) {
        console.error('Explain error:', err);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Could not generate explanation' });
        } else {
            res.end();
        }
    }
}