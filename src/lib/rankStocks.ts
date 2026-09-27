import type { Stock } from '../types';
import { sectorOf, type SectorKey } from './sectors';

export interface RankOptions {
  sector?: SectorKey;
  industry?: string;    // an exact Finnhub label, e.g. "Semiconductors"
  metric: 'changePercent' | 'marketCap';
  direction?: 'up' | 'down'; // omitted = biggest move either way (or biggest company)
  limit: number;
}

export function rankStocks(stocks: Stock[], options: RankOptions): Stock[] {
    const { sector, industry, metric, direction, limit } = options;
    // .filter() returns a new array, so sorting it can't mutate the input
    const pool = stocks.filter(
        (s) => (!sector || sectorOf(s.sector) === sector) && (!industry || s.sector === industry)
    );
    pool.sort((a, b) => {
        if (metric === 'marketCap') {
            return direction === 'down' ? a.marketCap - b.marketCap : b.marketCap - a.marketCap;
        }
        if (direction === 'up') return b.changePercent - a.changePercent;
        if (direction === 'down') return a.changePercent - b.changePercent;
        return Math.abs(b.changePercent) - Math.abs(a.changePercent);
    });

    return pool.slice(0, limit);
}