import { rankStocks } from './rankStocks';
import type { Stock } from '../types';

const make = (symbol: string, sector: string, changePercent: number, marketCap: number): Stock => ({
  symbol, name: symbol, sector, marketCap, price: 100, changePercent, lastUpdated: '',
});

const STOCKS: Stock[] = [
  make('AAPL', 'Technology', 1.5, 3_400_000),
  make('NVDA', 'Semiconductors', -6.2, 4_000_000),
  make('AMD', 'Semiconductors', 2.1, 250_000),
  make('JPM', 'Banking', 3.4, 700_000),
  make('XOM', 'Energy', -0.5, 500_000),
];

const symbols = (stocks: Stock[]) => stocks.map((s) => s.symbol);

describe('rankStocks', () => {
  it('ranks the best performers within a sector, up to the limit', () => {
    const result = rankStocks(STOCKS, { sector: 'technology', metric: 'changePercent', direction: 'up', limit: 2 });
    expect(symbols(result)).toEqual(['AMD', 'AAPL']);
  });

  it('ranks the worst performers', () => {
    const result = rankStocks(STOCKS, { metric: 'changePercent', direction: 'down', limit: 1 });
    expect(symbols(result)).toEqual(['NVDA']);
  });

  it('ranks the biggest moves either way when there is no direction', () => {
    const result = rankStocks(STOCKS, { metric: 'changePercent', limit: 3 });
    expect(symbols(result)).toEqual(['NVDA', 'JPM', 'AMD']);
  });

  it('ranks the largest companies by market cap', () => {
    const result = rankStocks(STOCKS, { metric: 'marketCap', direction: 'up', limit: 2 });
    expect(symbols(result)).toEqual(['NVDA', 'AAPL']);
  });

  it('does not mutate the input', () => {
    const copy = [...STOCKS];
    rankStocks(STOCKS, { metric: 'changePercent', direction: 'up', limit: 5 });
    expect(STOCKS).toEqual(copy);
  });
});