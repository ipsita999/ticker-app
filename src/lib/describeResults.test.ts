import { describeResults } from './describeResults';
import type { Stock } from '../types';

const make = (symbol: string, name: string, changePercent: number): Stock => ({
  symbol, name, sector: 'Technology', marketCap: 0, price: 100, changePercent, lastUpdated: '',
});

describe('describeResults', () => {
  it('describes a sector + direction question, leading with the top mover', () => {
    const results = [make('QCOM', 'Qualcomm Inc', -5.82), make('IBM', 'IBM Corp', -3.45)];
    expect(describeResults({ sector: 'technology', direction: 'down' }, results, 120)).toBe(
      'Here are the 2 tech stocks that are down today, biggest drops first. Qualcomm is down the most, at 5.82%.'
    );
  });

  it('uses singular wording for one result', () => {
    const results = [make('XOM', 'Exxon Mobil Corp', -5.5)];
    expect(describeResults({ sector: 'energy', direction: 'down', threshold: 5 }, results, 120)).toBe(
      "Here's the 1 energy stock that is down 5% or more today. Exxon Mobil is down 5.50%."
    );
  });

  it('suggests what to try when nothing matches', () => {
    expect(describeResults({ sector: 'energy', direction: 'up', threshold: 10 }, [], 120)).toBe(
      'No energy stocks are up 10% or more today among the 120 I track. Try a smaller move, or a different sector.'
    );
  });
});