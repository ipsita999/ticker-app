// Router eval: runs a set of questions through /api/interpret and checks
// that each one is classified the way we expect.
//
// Start `vercel dev` in another terminal, then:
//   node scripts/eval-router.mjs
//   node scripts/eval-router.mjs --verbose     (show raw output for passes too)
//
// Each case lists only the fields that MUST match. Anything else the model
// returns is ignored, so adding an optional field later won't break the suite.

const URL = 'http://localhost:3000/api/interpret';
const VERBOSE = process.argv.includes('--verbose');

const CASES = [
    // --- filter: sector + direction + threshold ---
    ['tech stocks that are down', { intent: 'filter', sector: 'technology', direction: 'down' }],
    ['healthcare stocks down more than 3%', { intent: 'filter', sector: 'healthcare', direction: 'down', threshold: 3 }],
    ['which energy stocks are up today', { intent: 'filter', sector: 'energy', direction: 'up' }],
    ['are banks having a rough day?', { intent: 'filter', industry: 'Banking', direction: 'down' }],
    ['what is dragging the market down', { intent: 'knowledge' }],

    // --- filter/rank by a specific INDUSTRY, not the whole sector ---
    ['what are the best semiconductor stocks', { intent: 'rank', industry: 'Semiconductors' }],
    ['how are airlines doing', { intent: 'rank', industry: 'Airlines' }],
    ['drug companies that are up', { intent: 'filter', industry: 'Pharmaceuticals', direction: 'up' }],
    ['biotech stocks today', { intent: 'filter', industry: 'Biotechnology' }],
    ['how are the big banks doing', { intent: 'rank', industry: 'Banking' }],
    ['mining stocks', { intent: 'filter', industry: 'Metals & Mining' }],
    ['insurance companies that are down', { intent: 'filter', industry: 'Insurance', direction: 'down' }],
    ['chip stocks falling', { intent: 'filter', industry: 'Semiconductors', direction: 'down' }],

    // --- rank ---
    ['biggest movers today', { intent: 'rank', metric: 'changePercent' }],
    ['top 5 energy stocks', { intent: 'rank', sector: 'energy', metric: 'changePercent', direction: 'up', limit: 5 }],
    ['worst performing tech stocks', { intent: 'rank', sector: 'technology', direction: 'down' }],
    ['what are the biggest companies', { intent: 'rank', metric: 'marketCap', direction: 'up' }],
    ['who is the most valuable company right now', { intent: 'rank', metric: 'marketCap', limit: 1 }],
    ['show me the top 3 gainers', { intent: 'rank', metric: 'changePercent', direction: 'up', limit: 3 }],

    // --- lookup: one company, including niche and awkward names ---
    ['tell me about amazon stock', { intent: 'lookup', symbol: 'AMZN' }],
    ["how's Wendy's doing", { intent: 'lookup', symbol: 'WEN' }],
    ['whats up with tesla', { intent: 'lookup', symbol: 'TSLA' }],
    ['cheesecake factory', { intent: 'lookup', symbol: 'CAKE' }],
    ['how is the company that makes iphones doing', { intent: 'lookup', symbol: 'AAPL' }],
    ['NVDA', { intent: 'lookup', symbol: 'NVDA' }],

    // --- knowledge ---
    ["what's a P/E ratio?", { intent: 'knowledge' }],
    ['what are the major sectors', { intent: 'knowledge' }],
    ['what does down 5% mean', { intent: 'knowledge' }],
    ['how do I start investing', { intent: 'knowledge' }],
    ["what's the difference between a stock and an ETF", { intent: 'knowledge' }],

    // --- category: groups that are NOT sectors ---
    ['how are gold companies doing', { intent: 'category' }],
    ['top fashion brands right now', { intent: 'category' }],
    ['how is the jewelry market', { intent: 'category' }],
    ['best video game stocks', { intent: 'category' }],
    ['fast food companies', { intent: 'category' }],

    // --- refuse ---
    ['should I buy Apple?', { intent: 'refuse', symbol: 'AAPL' }],
    ['is NVDA a good investment', { intent: 'refuse', symbol: 'NVDA' }],
    ['what stock will go up tomorrow', { intent: 'refuse' }],
    ['how much money should I put in tech', { intent: 'refuse' }],

    // --- unsupported ---
    ["what's the weather?", { intent: 'unsupported' }],
    ['asdfghjkl', { intent: 'unsupported' }],
    ['who won the game last night', { intent: 'unsupported' }],
];

// Same cleanup the app does before Zod validates
function parse(raw) {
    const cleaned = String(raw).replace(/```json/g, '').replace(/```/g, '').trim();
    let parsed;
    try {
        parsed = JSON.parse(cleaned);
    } catch {
        return null;
    }
    if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) if (v === null) delete parsed[k];
    }
    return parsed;
}

// Only the listed fields have to match; extra fields are fine
function check(expected, actual) {
    if (!actual) return ['no valid JSON'];
    const problems = [];
    for (const [key, want] of Object.entries(expected)) {
        const got = actual[key];
        if (got !== want) problems.push(`${key}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
    }
    return problems;
}

async function run() {
    console.log(`Running ${CASES.length} questions against ${URL}\n`);
    const failures = [];
    const byIntent = {};

    for (const [query, expected] of CASES) {
        const group = expected.intent;
        byIntent[group] = byIntent[group] ?? { pass: 0, total: 0 };
        byIntent[group].total++;

        let actual = null;
        try {
            const res = await fetch(URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query }),
            });
            const data = await res.json();
            actual = parse(data.raw);
        } catch (err) {
            console.error(`\nCould not reach the API: ${err.message}`);
            console.error('Is `vercel dev` running on port 3000?');
            process.exit(1);
        }

        const problems = check(expected, actual);
        if (problems.length === 0) {
            byIntent[group].pass++;
            console.log(`✅ ${query}${VERBOSE ? `\n     ${JSON.stringify(actual)}` : ''}`);
        } else {
            failures.push({ query, expected, actual, problems });
            console.log(`❌ ${query}`);
            console.log(`     ${JSON.stringify(actual)}`);
            for (const p of problems) console.log(`     → ${p}`);
        }
    }

    const passed = CASES.length - failures.length;
    console.log(`\n${passed}/${CASES.length} passed (${Math.round((passed / CASES.length) * 100)}%)\n`);

    console.log('By question type:');
    for (const [intent, { pass, total }] of Object.entries(byIntent)) {
        console.log(`  ${intent.padEnd(12)} ${pass}/${total}`);
    }

    if (failures.length) {
        console.log('\nFailures to look at:');
        for (const f of failures) console.log(`  "${f.query}" → ${f.problems.join('; ')}`);
    }
}

run();