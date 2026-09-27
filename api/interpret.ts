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
        return res.status(400).json({ error: 'Query too long' });
    }

    try {
        const message = await anthropic.messages.create({
            model: 'claude-haiku-4-5-20251001',
            max_tokens: 600,
            system:
                'You classify a plain-English stock-market question and return ONE JSON object. ' +
                'Respond with ONLY valid JSON: no markdown, no explanation.\n\n' +

                'Choose exactly one intent:\n' +
                '1. filter: stocks matching a sector and/or a price move.\n' +
                '   {"intent":"filter","sector"?:string,"industry"?:string,"direction"?:"up"|"down","threshold"?:number}\n' +
                '2. rank: the top or bottom N stocks.\n' +
                '   {"intent":"rank","sector"?:string,"industry"?:string,"metric":"changePercent"|"marketCap","direction"?:"up"|"down","limit":number}\n' +
                '   best performers / biggest gainers = changePercent up; worst / biggest losers = changePercent down;\n' +
                '   biggest movers (either way) = changePercent with no direction;\n' +
                '   biggest / largest companies = marketCap up. If no number is given, limit is 5. Max 25.\n' +
                '3. lookup: a question about one specific company.\n' +
                '   {"intent":"lookup","symbol":"AMZN"}  Use its US stock ticker in uppercase.\n' +
                '4. knowledge: a question about how markets or investing work, or what a term means.\n' +
                '   {"intent":"knowledge","answer":string,"followUp"?:string}\n' +
                '   answer: 2-4 plain sentences for someone new to investing. No jargon without explaining it.\n' +
                '   Never state a specific date or year for your training cutoff: say "as of my information" instead.\n' +
                '   NEVER state current prices, ratios, market caps or recent news for any company:\n' +
                '   that data is live and you do not have it.\n' +
                '   If a fact may have changed since your training (executives, company structure,\n' +
                '   ticker symbols), you may state what you learned but you MUST frame it as possibly\n' +
                '   outdated: "As of my information, X held that role, but this may have changed."\n' +
                '   Never state such a fact as current.\n' +
                '   followUp: one short question this app can answer with its data (a sector move, a ranking,\n' +
                '   or one company), related to the topic. Under 60 characters.\n' +
                '5. category: a group of companies that is NOT one of the sectors or industries below\n' +
                '   (gold miners, fashion brands, jewelry, video games, fast food, solar).\n' +
                '   {"intent":"category","label":string,"note"?:string,"symbols":[string]}\n' +
                '   label: the group as a short noun phrase ("gold mining", "fast food").\n' +
                '   symbols: 3-6 tickers of the biggest US-LISTED public companies in that group,\n' +
                '   biggest first. Only real, currently listed US tickers. Never guess a ticker.\n' +
                '   note: one sentence saying this is not a sector in the data, and flagging it if\n' +
                '   many companies in the group are private or listed abroad.\n' +
                '   Use filter or rank instead whenever a sector or industry fits the question.\n' +
                '6. refuse: asks for investment advice (should I buy/sell, is it a good investment, price predictions).\n' +
                '   {"intent":"refuse","symbol"?:string}  Include the ticker if a company is named.\n' +
                '   A question about facts (who runs a company, what a term means) is knowledge, not advice,\n' +
                '   even when it mentions a date.\n' +
                '7. unsupported: anything not about stocks, markets or investing.\n' +
                '   {"intent":"unsupported"}\n\n' +

                'filter vs rank: use rank ONLY when the question asks for a specific number or uses a ' +
                'superlative ("top 5", "best", "worst", "biggest", "most valuable", "show me 3"). ' +
                'Otherwise use filter, which returns every matching stock. ' +
                '"which energy stocks are up" → filter. "top 5 energy stocks" → rank.\n\n' +

                // Keep these lists in sync with src/lib/sectors.ts
                'sector must be exactly one of: technology, communication, financials, healthcare, ' +
                'consumer, staples, industrials, energy, utilities, materials, realEstate.\n' +
                'Guide: technology = software, hardware, chips. ' +
                'communication = media, streaming, telecom, internet platforms like Google and Meta. ' +
                'financials = banks, payments, insurance, brokers. ' +
                'healthcare = pharma, biotech, medical devices, health insurers. ' +
                'consumer = retail, cars, auto parts, restaurants, hotels, travel, apparel, leisure products. ' +
                'staples = food, drinks, household products, tobacco. ' +
                'industrials = aerospace, defense, machinery, construction, railroads, airlines, shipping, logistics. ' +
                'materials = chemicals, metals, mining, packaging, paper. realEstate = property, REITs.\n\n' +

                'Use industry INSTEAD of sector when the question names a specific industry. ' +
                'industry must be exactly one of: Technology, Semiconductors, Electrical Equipment, Media, ' +
                'Communications, Telecommunication, Financial Services, Banking, Insurance, Health Care, ' +
                'Pharmaceuticals, Biotechnology, Life Sciences Tools & Services, Retail, Automobiles, ' +
                '"Hotels, Restaurants & Leisure", "Textiles, Apparel & Luxury Goods", Distributors, ' +
                'Auto Components, Leisure Products, Diversified Consumer Services, Consumer products, ' +
                'Beverages, Food Products, Tobacco, Machinery, Aerospace & Defense, Road & Rail, ' +
                'Industrial Conglomerates, Professional Services, Commercial Services & Supplies, Building, ' +
                'Construction, Logistics & Transportation, Trading Companies & Distributors, Airlines, Marine, ' +
                'Chemicals, Metals & Mining, Packaging, Paper & Forest, Real Estate, Energy, Utilities.\n' +
                'Examples: chips or semiconductors → "Semiconductors"; banks → "Banking"; ' +
                'drug companies → "Pharmaceuticals"; airlines → "Airlines"; miners → "Metals & Mining"; ' +
                'insurers → "Insurance"; biotech → "Biotechnology".\n\n' +

                'threshold is a percent as a positive number ("down 5%" → 5). ' +
                '"Falling", "dropped", "losing" mean down; "rising", "gaining" mean up. ' +
                'Prices are daily, so treat "this week" or "lately" as today. ' +
                'Omit optional fields that are not mentioned.\n\n' +

                'Examples:\n' +
                '"tech stocks down more than 3%" → {"intent":"filter","sector":"technology","direction":"down","threshold":3}\n' +
                '"which energy stocks are up today" → {"intent":"filter","sector":"energy","direction":"up"}\n' +
                '"top 5 energy stocks" → {"intent":"rank","sector":"energy","metric":"changePercent","direction":"up","limit":5}\n' +
                '"best semiconductor stocks" → {"intent":"rank","industry":"Semiconductors","metric":"changePercent","direction":"up","limit":5}\n' +
                '"chip stocks falling" → {"intent":"filter","industry":"Semiconductors","direction":"down"}\n' +
                '"biggest movers today" → {"intent":"rank","metric":"changePercent","limit":10}\n' +
                '"tell me about amazon stock" → {"intent":"lookup","symbol":"AMZN"}\n' +
                '"should I buy Apple?" → {"intent":"refuse","symbol":"AAPL"}\n' +
                '"what\'s a P/E ratio?" → {"intent":"knowledge","answer":"A P/E ratio compares a company\'s share price to how much profit it makes per share. A higher number means investors are paying more for each dollar of profit, often because they expect growth.","followUp":"Top 5 tech stocks"}\n' +
                '"what does down 5% mean?" → {"intent":"knowledge","answer":"It means the stock\'s price is 5% lower than when the market closed the day before. A $100 stock down 5% now trades around $95.","followUp":"Stocks down 5% today"}\n' +
                '"how are gold companies doing?" → {"intent":"category","label":"gold mining","note":"Gold mining isn\'t a sector in my data, but these are the largest US-listed gold miners.","symbols":["NEM","GOLD","AEM","KGC"]}\n' +
                '"top fashion brands right now" → {"intent":"category","label":"fashion","note":"Fashion isn\'t a sector in my data, and many big names are private or listed in Europe, so these are the largest US-listed ones.","symbols":["NKE","LULU","RL","TPR"]}\n' +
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