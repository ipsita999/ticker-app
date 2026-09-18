import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic();

export default async function handler(req: any, res: any) {
      // Only allow POST
 if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed'});
}

const {query} = req.body ?? {};

  // Guard 1: must be a non-empty string
if (typeof query !== 'string' || query.trim() === '') {
    return res.status(400). json({error: 'Query is required'});
}

// Guard 2: length cap — reject anything absurd before it reaches the LLM

if (query.length > 200) {
    return res.status(400).json({error: 'Query too long'})
}

try {
    const message = await anthropic.messages.create({
        model:'claude-haiku-4-5-20251001',
        max_tokens: 150,
        system:
            'You convert a plain-English stock query into a JSON filter object. ' +
            'Respond with ONLY valid JSON, no markdown, no explanation. ' +
            'Shape: { "sector"?: string, "direction"?: "up" | "down", "threshold"?: number }. ' +
            'threshold is a percent as a positive number. Omit fields not mentioned. ' +
            'If the query is not about filtering stocks, return {}.',
        messages: [{role: 'user', content: query }],

    });
   const text = message.content[0].type === 'text' ? message.content[0].text : '{}';
   
   return res.status(200).json({raw: text});
} catch (err) {
    console.error('LLM error:', err);
    return res.status(500).json({ error: 'Could not interpret query'});
}

}