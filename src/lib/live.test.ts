import { liveQuote } from './live';
import type { Stock } from '../types';

const stock: Stock = {
  symbol: 'AAPL',
  name: 'Apple Inc',
  sector: 'Technology',
  marketCap: 0,
  price: 110,            // yesterday's close was 100
  changePercent: 10,
  lastUpdated: '',
};

describe('liveQuote', () => {
  it('keeps the snapshot when there is no live price', () => {
    expect(liveQuote(stock)).toEqual({ price: 110, changePercent: 10 });
  });

  it("recalculates the change against yesterday's close", () => {
    const result = liveQuote(stock, 105);
    expect(result.price).toBe(105);
    expect(result.changePercent).toBeCloseTo(5, 10);   // 105 vs a close of 100
  });

  it('can flip a gain into a loss', () => {
    expect(liveQuote(stock, 95).changePercent).toBeCloseTo(-5, 10);
  });

  it('ignores a nonsense live price', () => {
    expect(liveQuote(stock, 0)).toEqual({ price: 110, changePercent: 10 });
  });
});