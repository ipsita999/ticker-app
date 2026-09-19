// Run: FINNHUB_KEY=your_key node scripts/build-stocks.mjs [limit]
// Example: FINNHUB_KEY=xxx node scripts/build-stocks.mjs 120
// Safe to stop and re-run: it resumes from where it left off.
import fs from 'fs';
import path from 'path';

const KEY = process.env.FINNHUB_KEY;
if (!KEY) {
  console.error('Set FINNHUB_KEY first: FINNHUB_KEY=xxx node scripts/build-stocks.mjs');
  process.exit(1);
}

const TICKERS_FILE = path.join(process.cwd(), 'scripts', 'tickers.txt');
const OUT = path.join(process.cwd(), 'src', 'data', 'stocks.json');
const SAVE_EVERY = 50;
const LIMIT = Number(process.argv[2]) || Infinity; // optional: only the first N tickers

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Input ---------------------------------------------------------------
function loadTickers() {
  const text = fs.readFileSync(TICKERS_FILE, 'utf8');
  const tickers = text
    .split('\n')
    .map((line) => line.split('#')[0])          // drop comments
    .join(' ')
    .split(/[\s,'"]+/)                           // commas, quotes, spaces, newlines
    .map((t) => t.trim().toUpperCase())
    .filter((t) => t !== '');
  return [...new Set(tickers)].slice(0, LIMIT); // dedupe, then apply limit
}

// --- Resume: load whatever a previous run already saved -------------------
function loadExisting() {
  if (!fs.existsSync(OUT)) return [];
  try {
    return JSON.parse(fs.readFileSync(OUT, 'utf8'));
  } catch {
    console.warn('Existing stocks.json is unreadable, starting fresh.');
    return [];
  }
}

// --- Output: atomic write -------------------------------------------------
function save(results) {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const tmp = OUT + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(results, null, 2));
  fs.renameSync(tmp, OUT); // swap in the finished file in one step
}

// --- Network: one retry ---------------------------------------------------
async function fetchJson(url) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url);
      if (res.status === 429) throw new Error('rate limited');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === 2) throw err;
      process.stdout.write(`(retrying: ${err.message}) `);
      await sleep(5000); // back off before the second try
    }
  }
}

async function fetchStock(symbol) {
  try {
    const profile = await fetchJson(
      `https://finnhub.io/api/v1/stock/profile2?symbol=${symbol}&token=${KEY}`
    );
    await sleep(1100);
    const quote = await fetchJson(
      `https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${KEY}`
    );
    await sleep(1100);

    if (!profile.name) {
      console.log('skip (no profile)');
      return null;
    }
    return {
      symbol,
      name: profile.name,
      sector: profile.finnhubIndustry || 'Unknown',
      marketCap: profile.marketCapitalization || 0,
      price: quote.c || 0,
      changePercent: quote.dp || 0,
      lastUpdated: new Date().toISOString(),
    };
  } catch (err) {
    console.log(`error: ${err.message}`);
    return null;
  }
}

// --- Main -----------------------------------------------------------------
async function main() {
  const tickers = loadTickers();
  const results = loadExisting();
  const done = new Set(results.map((s) => s.symbol));
  const todo = tickers.filter((t) => !done.has(t));

  console.log(`${tickers.length} tickers · ${done.size} already done · ${todo.length} to fetch`);
  console.log(`Estimated time: ~${Math.ceil((todo.length * 2.3) / 60)} min\n`);

  let sinceSave = 0;
  const skipped = [];

  for (let i = 0; i < todo.length; i++) {
    const symbol = todo[i];
    process.stdout.write(`[${i + 1}/${todo.length}] ${symbol}... `);
    const stock = await fetchStock(symbol);

    if (stock) {
      results.push(stock);
      sinceSave++;
      console.log(`ok (${stock.sector})`);
    } else {
      skipped.push(symbol);
    }

    if (sinceSave >= SAVE_EVERY) {
      save(results);
      sinceSave = 0;
      console.log(`  💾 saved (${results.length} total)`);
    }
  }

  save(results);
  console.log(`\nDone. ${results.length} stocks in ${OUT}`);
  if (skipped.length) console.log(`Skipped (${skipped.length}): ${skipped.join(', ')}`);

  // Sector summary: you need this list for the LLM router next
  const counts = {};
  for (const s of results) counts[s.sector] = (counts[s.sector] || 0) + 1;
  console.log('\nSectors found:');
  console.table(counts);
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});