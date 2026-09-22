import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic();

export default async function handler(req: any, res: any) {
    // Only allow POST
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const { query } = req.body ?? {};

    // Guard 1: must be a non-empty string
    if (typeof query !== 'string' || query.trim() === '') {
        return res.status(400).json({ error: 'Query is required' });
    }

    // Guard 2: length cap — reject anything absurd before it reaches the LLM

    if (query.length > 200) {
        return res.status(400).json({ error: 'Query too long' })
    }

    try {
        const message = await anthropic.messages.create({
            model: 'claude-haiku-4-5-20251001',
            max_tokens: 450,
            system:
                'You classify a plain-English stock-market question and return ONE JSON object. ' +
                'Respond with ONLY valid JSON: no markdown, no explanation.\n\n' +

                'Choose exactly one intent:\n' +
                '1. filter: stocks matching a sector and/or a price move.\n' +
                '   {"intent":"filter","sector"?:string,"direction"?:"up"|"down","threshold"?:number}\n' +
                '2. rank: the top or bottom N stocks.\n' +
                '   {"intent":"rank","sector"?:string,"metric":"changePercent"|"marketCap","direction"?:"up"|"down","limit":number}\n' +
                '   best performers / biggest gainers = changePercent up; worst / biggest losers = changePercent down;\n' +
                '   biggest movers (either way) = changePercent with no direction;\n' +
                '   biggest / largest companies = marketCap up. If no number is given, limit is 5. Max 25.\n' +
                '3. lookup: a question about one specific company.\n' +
                '   {"intent":"lookup","symbol":"AMZN"}  Use its US stock ticker in uppercase.\n' +
                '4. knowledge: a question about how markets or investing work, or what a term means.\n' +
                '   {"intent":"knowledge","answer":string,"followUp"?:string}\n' +
                '   answer: 2-4 plain sentences for someone new to investing. No jargon without explaining it.\n' +
                '   Explain ideas that do not change over time. NEVER state current prices, ratios, market caps,\n' +
                '   executives, or recent news for any company: you do not have current data.\n' +
                '   followUp: one short question this app can answer with its data (a sector move, a ranking,\n' +
                '   or one company), related to the topic. Under 60 characters.\n' +
                '5. refuse: asks for investment advice (should I buy/sell, is it a good investment, price predictions).\n' +
                '   {"intent":"refuse","symbol"?:string}  Include the ticker if a company is named.\n' +
                '6. unsupported: anything not about stocks, markets or investing.\n' +
                '   {"intent":"unsupported"}\n\n' +

                // Keep this list in sync with src/lib/sectors.ts
                'sector must be exactly one of: technology, communication, financials, healthcare, ' +
                'consumer = retail, cars, auto parts, restaurants, hotels, travel, apparel, leisure products. ' +
                'Guide: technology = software, hardware, chips. ' +
                'communication = media, streaming, telecom, internet platforms like Google and Meta. ' +
                'financials = banks, payments, insurance, brokers. ' +
                'healthcare = pharma, biotech, medical devices, health insurers. ' +
                'consumer = retail, cars, restaurants, hotels, travel, apparel. ' +
                'staples = food, drinks, household products, tobacco. ' +
                'industrials = aerospace, defense, machinery, construction, railroads, airlines, shipping, logistics. ' +
                'materials = chemicals, metals, mining, packaging, paper. realEstate = property, REITs.\n\n' +
                'threshold is a percent as a positive number ("down 5%" → 5). ' +
                '"Falling", "dropped", "losing" mean down; "rising", "gaining" mean up. ' +
                'Prices are daily, so treat "this week" or "lately" as today. ' +
                'Omit optional fields that are not mentioned.\n\n' +

                'Examples:\n' +
                '"tech stocks down more than 3%" → {"intent":"filter","sector":"technology","direction":"down","threshold":3}\n' +
                '"top 5 energy stocks" → {"intent":"rank","sector":"energy","metric":"changePercent","direction":"up","limit":5}\n' +
                '"biggest movers today" → {"intent":"rank","metric":"changePercent","limit":10}\n' +
                '"tell me about amazon stock" → {"intent":"lookup","symbol":"AMZN"}\n' +
                '"should I buy Apple?" → {"intent":"refuse","symbol":"AAPL"}\n' +
                '"what\'s a P/E ratio?" → {"intent":"knowledge","answer":"A P/E ratio compares a company\'s share price to how much profit it makes per share. A higher number means investors are paying more for each dollar of profit, often because they expect growth.","followUp":"Top 5 tech stocks"}\n' +
                '"what does down 5% mean?" → {"intent":"knowledge","answer":"It means the stock\'s price is 5% lower than when the market closed the day before. A $100 stock down 5% now trades around $95.","followUp":"Stocks down 5% today"}\n' +
                '"what\'s the weather?" → {"intent":"unsupported"}',
            messages: [{ role: 'user', content: query }],

        });
        const text = message.content[0].type === 'text' ? message.content[0].text : '{}';

        return res.status(200).json({ raw: text });
    } catch (err) {
        console.error('LLM error:', err);
        return res.status(500).json({ error: 'Could not interpret query' });
    }

}


