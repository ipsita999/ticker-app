// Run: node --env-file=.env scripts/refresh-prices.mjs
// Updates price + % change for every stock in src/data/stocks.json,
// and appends each day's close to src/data/history.json.
// Names and sectors are left alone: they don't change.
import fs from 'fs';
import path from 'path';

const KEY = process.env.FINNHUB_KEY;
if (!KEY) {
  console.error('Set FINNHUB_KEY first: node --env-file=.env scripts/refresh-prices.mjs');
  process.exit(1);
}

const FILE = path.join(process.cwd(), 'src', 'data', 'stocks.json');
const HISTORY = path.join(process.cwd(), 'src', 'data', 'history.json');
const SAVE_EVERY = 50;
const FRESH_MINUTES = 30;  // resume: skip stocks refreshed this recently
const KEEP_DAYS = 400;     // about 18 months of trading days

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function writeJson(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}

async function fetchQuote(symbol) {
  const url = `https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${KEY}`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url);
      if (res.status === 429) throw new Error('rate limited');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === 2) throw err;
      process.stdout.write(`(retrying: ${err.message}) `);
      await sleep(5000);
    }
  }
}

// One entry per stock per day: { AAPL: [["2026-09-21", 338.98], ...] }
// Re-running on the same day replaces that day's entry instead of adding a second.
function appendHistory(stocks) {
  let history = {};
  if (fs.existsSync(HISTORY)) {
    try {
      history = JSON.parse(fs.readFileSync(HISTORY, 'utf8'));
    } catch {
      console.warn('history.json unreadable, starting a new one');
    }
  }

  let added = 0;
  for (const s of stocks) {
    if (!s.price || !s.lastUpdated) continue;
    const day = s.lastUpdated.slice(0, 10); // "2026-09-21"
    const rows = history[s.symbol] ?? [];

    const last = rows[rows.length - 1];
    if (last && last[0] === day) {
      last[1] = s.price;          // same day: keep the latest price
    } else {
      rows.push([day, s.price]);  // a new trading day
      added++;
    }

    history[s.symbol] = rows.slice(-KEEP_DAYS); // don't grow forever
  }

  writeJson(HISTORY, history);
  const days = history['AAPL'] ? history['AAPL'].length : 0;
  console.log(`History: ${added} new daily closes recorded (${days} days on file so far)`);
}

async function main() {
  const stocks = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const cutoff = Date.now() - FRESH_MINUTES * 60_000;

  // These are the same objects as in `stocks`, so updating one updates the file's data
  const todo = stocks.filter((s) => !s.refreshedAt || Date.parse(s.refreshedAt) < cutoff);

  console.log(`${stocks.length} stocks · ${stocks.length - todo.length} refreshed recently · ${todo.length} to update`);
  console.log(`Estimated time: ~${Math.ceil((todo.length * 1.15) / 60)} min\n`);

  let sinceSave = 0;
  const failed = [];

  for (let i = 0; i < todo.length; i++) {
    const s = todo[i];
    process.stdout.write(`[${i + 1}/${todo.length}] ${s.symbol}... `);
    try {
      const q = await fetchQuote(s.symbol);
      if (q.c == null || q.c === 0) {
        console.log('no quote');
        failed.push(s.symbol);
      } else {
        s.price = q.c;
        s.changePercent = q.dp ?? 0;
        // q.t = time of the last trade (seconds), the honest "as of" time
        s.lastUpdated = q.t ? new Date(q.t * 1000).toISOString() : new Date().toISOString();
        s.refreshedAt = new Date().toISOString(); // when WE fetched it, used for resume
        sinceSave++;
        console.log(`${s.changePercent >= 0 ? '+' : ''}${s.changePercent.toFixed(2)}%`);
      }
    } catch (err) {
      console.log(`error: ${err.message}`);
      failed.push(s.symbol);
    }
    await sleep(1100);

    if (sinceSave >= SAVE_EVERY) {
      writeJson(FILE, stocks);
      sinceSave = 0;
      console.log('  💾 saved');
    }
  }

  writeJson(FILE, stocks);
  appendHistory(stocks);

  console.log(`\nDone. Refreshed ${todo.length - failed.length} of ${todo.length}.`);
  if (failed.length) console.log(`Failed (${failed.length}): ${failed.join(', ')}`);
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});