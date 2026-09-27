import type { Stock } from '../types';
import { sectorOf, type SectorKey } from './sectors';

export interface StockFilter {
  sector?: SectorKey;
  industry?: string;    // an exact Finnhub label, e.g. "Semiconductors"
  direction?: 'up' | 'down';
  threshold?: number;
}

export function applyFilter(stocks: Stock[], filter: StockFilter): Stock[] {
  const { sector, industry, direction, threshold } = filter;

  const matches = stocks.filter((s) => {
    if (industry && s.sector !== industry) return false;
    if (sector && sectorOf(s.sector) !== sector) return false;
    const change = s.changePercent;
    if (direction === 'up' && change <= 0) return false;
    if (direction === 'down' && change >= 0) return false;
    if (threshold != null && Math.abs(change) < threshold) return false;
    return true;
  });

  // .filter() already returned a new array, so sorting it can't mutate the input
  return matches.sort((a, b) => {
    if (direction === 'up') return b.changePercent - a.changePercent;   // biggest gain first
    if (direction === 'down') return a.changePercent - b.changePercent; // biggest drop first
    return Math.abs(b.changePercent) - Math.abs(a.changePercent);      // biggest move first
  });
}