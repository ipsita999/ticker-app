import { describeRank, describeLookup, describeCategory} from './describeResults';
import type { Stock } from '../types';

const make = (symbol: string, name: string, changePercent: number, marketCap = 0): Stock => ({
    symbol, name, sector: 'Technology', marketCap, price: 100, changePercent, lastUpdated: '',
});

describe('describeRank', () => {
    it('describes the best performers, leading with the top one', () => {
        const results = [make('AMD', 'Advanced Micro Devices Inc', 2.1), make('AAPL', 'Apple Inc', 1.5)];
        expect(describeRank({ sector: 'technology', metric: 'changePercent', direction: 'up', limit: 5 }, results)).toBe(
            'Here are the 2 best-performing tech stocks today. Advanced Micro Devices is up the most, at 2.10%.'
        );
    });

    it('stays honest when even the best performer is down', () => {
        const results = [make('XOM', 'Exxon Mobil Corp', -0.5), make('CVX', 'Chevron Corp', -1.2)];
        expect(describeRank({ sector: 'energy', metric: 'changePercent', direction: 'up', limit: 5 }, results)).toBe(
            'Here are the 2 best-performing energy stocks today. Even the best of them, Exxon Mobil, is down 0.50%.'
        );
    });

    it('describes the largest companies by market value', () => {
        const results = [make('NVDA', 'NVIDIA Corp', 1, 4_000_000), make('AAPL', 'Apple Inc', 1, 3_400_000)];
        expect(describeRank({ metric: 'marketCap', direction: 'up', limit: 2 }, results)).toBe(
            'Here are the 2 largest companies I track, by market value. NVIDIA is the largest, at $4.00 trillion.'
        );
    });
});

describe('describeLookup', () => {
    it('describes one company in a sentence', () => {
        expect(describeLookup(make('AAPL', 'Apple Inc', 1.5))).toBe('Apple is up 1.50% today, at $100.00.');
    });
    it('answers "top 1" as a single pick, not "I only track one"', () => {
        const results = [make('NVDA', 'NVIDIA Corp', 1, 4_000_000)];
        expect(describeRank({ metric: 'marketCap', direction: 'up', limit: 1 }, results)).toBe(
            'NVIDIA is the largest company I track, at $4.00 trillion.'
        );
    });

    it('says "I only track one" when a sector has fewer stocks than asked for', () => {
        const results = [make('PLD', 'Prologis Inc', 0.5)];
        expect(describeRank({ sector: 'realEstate', metric: 'changePercent', direction: 'up', limit: 5 }, results)).toBe(
            'I only track one real estate stock right now. Prologis is up 0.50% today, at $100.00.'
        );
    });

});

describe('describeCategory', () => {
  it('leads with the note, then how the group is doing', () => {
    const results = [make('NEM', 'Newmont Corp', 3.2), make('AEM', 'Agnico Eagle Mines', -1.1)];
    expect(describeCategory('gold mining', 'Gold mining isn\'t a sector in my data.', results)).toBe(
      "Gold mining isn't a sector in my data. Here are 2 gold mining companies I could look up, and they're split today. Newmont leads, up 3.20%."
    );
  });

  it('suggests what to try when nothing resolved', () => {
    expect(describeCategory('jewelry', undefined, [])).toBe(
      "I couldn't look up any listed jewelry companies. Try naming a company, or ask about a sector like energy or healthcare."
    );
  });
});