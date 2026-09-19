// Run: node scripts/extract-tickers.mjs
// Reads the iShares IWB holdings CSV and writes scripts/tickers.txt,
// ordered by fund weight (biggest companies first).
import fs from 'fs';
import path from 'path';

const IN = path.join(process.cwd(), 'scripts', 'IWB_holdings.csv');
const OUT = path.join(process.cwd(), 'scripts', 'tickers.txt');

const lines = fs.readFileSync(IN, 'utf8').split('\n');

// The real table starts at the header row; everything above it is fund info
const start = lines.findIndex((line) => line.startsWith('Ticker,'));
if (start === -1) {
  console.error('Could not find the "Ticker," header row.');
  process.exit(1);
}

const tickers = [];
const seenCompanies = new Set();
let skipped = 0;

for (const line of lines.slice(start + 1)) {
  // Every data field is wrapped in quotes, so grab what's between each pair
  const fields = [...line.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  if (fields.length < 4) continue; // blank line or footer text

  const [rawTicker, name, , assetClass] = fields;
  if (assetClass !== 'Equity' || !rawTicker || rawTicker === '-') {
    skipped++;
    continue;
  }

  // "ALPHABET CLASS A" and "ALPHABET CLASS C" are the same company: keep the first
  const company = name.replace(/\s+CLASS\s+[A-Z]$/i, '').trim();
  if (seenCompanies.has(company)) {
    skipped++;
    continue;
  }
  seenCompanies.add(company);

  tickers.push(rawTicker.trim().replace(/\s+/g, '.')); // "BRK B" → "BRK.B"
}

const header = `# Russell 1000 (from iShares IWB holdings), biggest first. ${tickers.length} tickers.\n`;
fs.writeFileSync(OUT, header + tickers.join('\n') + '\n');

console.log(`Wrote ${tickers.length} tickers to ${OUT} (skipped ${skipped} non-equity or duplicate rows)`);
console.log('First 10:', tickers.slice(0, 10).join(', '));