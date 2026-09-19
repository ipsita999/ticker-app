import { applyFilter } from './applyFilter';
import type { Stock } from '../types';

// Small made-up stocks with fixed numbers, so results never change
const make = (symbol: string, sector: string, changePercent: number): Stock => ({
  symbol, name: symbol, sector, marketCap: 0, price: 100, changePercent, lastUpdated: '',
});

const STOCKS: Stock[] = [
  make('AAPL', 'Technology', 1.5),
  make('NVDA', 'Semiconductors', -6.2),
  make('AMD', 'Semiconductors', -2.1),
  make('JPM', 'Banking', 3.4),
  make('XOM', 'Energy', -5.5),
];

describe('applyFilter', () => {
  it('matches every industry inside a broad sector', () => {
    const result = applyFilter(STOCKS, { sector: 'technology' });
    expect(result.map((s) => s.symbol).sort()).toEqual(['AAPL', 'AMD', 'NVDA']);
  });

  it('filters by direction and threshold', () => {
    const result = applyFilter(STOCKS, { direction: 'down', threshold: 5 });
    expect(result.map((s) => s.symbol)).toEqual(['NVDA', 'XOM']);
  });

  it('combines sector, direction and threshold', () => {
    const result = applyFilter(STOCKS, { sector: 'technology', direction: 'down', threshold: 5 });
    expect(result.map((s) => s.symbol)).toEqual(['NVDA']);
  });

  it('sorts gainers biggest first', () => {
    const result = applyFilter(STOCKS, { direction: 'up' });
    expect(result.map((s) => s.symbol)).toEqual(['JPM', 'AAPL']);
  });

  it('does not mutate the input', () => {
    const copy = [...STOCKS];
    applyFilter(STOCKS, { direction: 'down' });
    expect(STOCKS).toEqual(copy);
  });
});