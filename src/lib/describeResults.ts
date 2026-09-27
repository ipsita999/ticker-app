import type { StockFilter } from './applyFilter';
import type { RankOptions } from './rankStocks';
import type { Stock } from '../types';
import { SECTORS } from './sectors';
import { formatPrice } from './format';

// "Qualcomm Inc" → "Qualcomm", "Accenture PLC" → "Accenture"
export function cleanName(name: string): string {
  return name.replace(/,?\s+(Inc|Corp|Corporation|PLC|Co|Ltd|Company|Holdings)\.?$/i, '');
}

// Finnhub reports market cap in millions of dollars
function formatCap(millions: number): string {
  if (millions >= 1_000_000) return `$${(millions / 1_000_000).toFixed(2)} trillion`;
  if (millions >= 1_000) return `$${(millions / 1_000).toFixed(1)} billion`;
  return `$${Math.round(millions)} million`;
}

const pctOf = (s: Stock) => `${Math.abs(s.changePercent).toFixed(2)}%`;
const dirOf = (s: Stock) => (s.changePercent >= 0 ? 'up' : 'down');

// ---- lookup: one company -------------------------------------------------
export function describeLookup(stock: Stock): string {
  const name = cleanName(stock.name);
  const price = formatPrice(stock.price);
  if (stock.changePercent === 0) return `${name} is flat today, at ${price}.`;
  return `${name} is ${dirOf(stock)} ${pctOf(stock)} today, at ${price}.`;
}

// ---- filter: sector / direction / threshold ------------------------------
export function describeResults(filter: StockFilter, results: Stock[], trackedCount: number): string {
  const { sector, direction, threshold } = filter;
  const n = results.length;
  const one = n === 1;
  const kind = sector ? `${SECTORS[sector].short} ` : '';

  // What the stocks are doing, e.g. "down 5% or more today"
  let doing = '';
  if (direction && threshold != null) doing = `${direction} ${threshold}% or more today`;
  else if (direction) doing = `${direction} today`;
  else if (threshold != null) doing = `moving ${threshold}% or more today`;

  if (n === 0) {
    return `No ${kind}stocks ${doing ? `are ${doing}` : 'found'} among the ${trackedCount} I track. ` +
      'Try a smaller move, or a different sector.';
  }

  const intro = one ? "Here's the" : 'Here are the';
  const noun = one ? 'stock' : 'stocks';
  const verb = one ? 'is' : 'are';
  const order =
    one ? '' :
    direction === 'up' ? ', biggest gains first' :
    direction === 'down' ? ', biggest drops first' :
    ', biggest moves first';

  const first = `${intro} ${n} ${kind}${noun}${doing ? ` that ${verb} ${doing}` : ''}${order}.`;

  // Lead with the most notable stock (results are already sorted)
  const top = results[0];
  const second = one
    ? `${cleanName(top.name)} is ${dirOf(top)} ${pctOf(top)}.`
    : direction
      ? `${cleanName(top.name)} is ${dirOf(top)} the most, at ${pctOf(top)}.`
      : `${cleanName(top.name)} moved the most, ${dirOf(top)} ${pctOf(top)}.`;

  return `${first} ${second}`;
}

// ---- rank: top / bottom N --------------------------------------------------
export function describeRank(options: RankOptions, results: Stock[]): string {
  const { sector, metric, direction } = options;
  const n = results.length;
  const kind = sector ? `${SECTORS[sector].short} ` : '';

  if (n === 0) return `I don't track any ${kind}stocks yet. Try a different sector.`;

  const top = results[0];
  const name = cleanName(top.name);

  if (n === 1) {
    // Fewer results than asked for: the sector really only has one stock
    if (options.limit > 1) return `I only track one ${kind}stock right now. ${describeLookup(top)}`;
    // Asked for exactly one ("the most valuable company")
    if (metric === 'marketCap') {
      const size = direction === 'down' ? 'smallest' : 'largest';
      return `${name} is the ${size} ${kind}company I track, at ${formatCap(top.marketCap)}.`;
    }
    if (direction === 'up') return `${name} is the best-performing ${kind}stock today, ${dirOf(top)} ${pctOf(top)}.`;
    if (direction === 'down') return `${name} is the worst-performing ${kind}stock today, ${dirOf(top)} ${pctOf(top)}.`;
    return `${name} is today's biggest ${kind}mover, ${dirOf(top)} ${pctOf(top)}.`;
  }

  if (metric === 'marketCap') {
    const size = direction === 'down' ? 'smallest' : 'largest';
    return `Here are the ${n} ${size} ${kind}companies I track, by market value. ` +
      `${name} is the ${size}, at ${formatCap(top.marketCap)}.`;
  }

  if (direction === 'up') {
    return `Here are the ${n} best-performing ${kind}stocks today. ` +
      (top.changePercent >= 0
        ? `${name} is up the most, at ${pctOf(top)}.`
        : `Even the best of them, ${name}, is down ${pctOf(top)}.`);
  }

  if (direction === 'down') {
    return `Here are the ${n} worst-performing ${kind}stocks today. ` +
      (top.changePercent <= 0
        ? `${name} is down the most, at ${pctOf(top)}.`
        : `Even the worst of them, ${name}, is up ${pctOf(top)}.`);
  }

  return `Here are today's ${n} biggest ${kind}movers, up or down. ` +
    `${name} moved the most, ${dirOf(top)} ${pctOf(top)}.`;
}

export function describeCategory(label: string, note: string | undefined, results: Stock[]): string {
  const lead = note ? `${note} ` : '';

  if (results.length === 0) {
    return `${lead}I couldn't look up any listed ${label} companies. ` +
      'Try naming a company, or ask about a sector like energy or healthcare.';
  }

  if (results.length === 1) return `${lead}${describeLookup(results[0])}`;

  const up = results.filter((s) => s.changePercent > 0).length;
  const down = results.filter((s) => s.changePercent < 0).length;
  const mood =
    up > down ? `${up} of the ${results.length} are up today` :
    down > up ? `${down} of the ${results.length} are down today` :
    'they\'re split today';

  const top = results[0];
  return `${lead}Here are ${results.length} ${label} companies I could look up, and ${mood}. ` +
    `${cleanName(top.name)} leads, ${dirOf(top)} ${pctOf(top)}.`;
}