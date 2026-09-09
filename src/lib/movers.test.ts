import { describe, it, expect } from 'vitest';
import { sortByAbsoluteChange, topMovers } from './movers';
import type { Quote } from '../types';

const makeQuote = (symbol: string, changePercent: number): Quote => ({
  symbol,
  price: 100,
  change: 0,
  changePercent,
});

describe('sortByAbsoluteChange', () => {
  it('sorts by biggest absolute move first, ignoring direction', () => {
    const quotes = [
      makeQuote('A', 2),
      makeQuote('B', -8),
      makeQuote('C', 3),
    ];
    const sorted = sortByAbsoluteChange(quotes);
    expect(sorted.map((q) => q.symbol)).toEqual(['B', 'C', 'A']);
  });

  it('does not mutate the original array', () => {
    const quotes = [makeQuote('A', 2), makeQuote('B', -8)];
    const original = [...quotes];
    sortByAbsoluteChange(quotes);
    expect(quotes).toEqual(original);
  });
});

describe('topMovers', () => {
  it('returns at most the limit', () => {
    const quotes = [
      makeQuote('A', 1),
      makeQuote('B', 2),
      makeQuote('C', 3),
    ];
    expect(topMovers(quotes, 2)).toHaveLength(2);
  });
});