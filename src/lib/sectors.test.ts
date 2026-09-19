import { SECTORS, SECTOR_KEYS, sectorOf } from './sectors';
import stocks from '../data/stocks.json';

describe('sectors', () => {
  it('maps a fine-grained industry to its broad sector', () => {
    expect(sectorOf('Semiconductors')).toBe('technology');
    expect(sectorOf('Banking')).toBe('financials');
  });

  it('returns undefined for an unknown industry', () => {
    expect(sectorOf('Underwater Basket Weaving')).toBeUndefined();
  });

  it('never puts one industry in two sectors', () => {
    const all = SECTOR_KEYS.flatMap((key) => [...SECTORS[key].industries]);
    expect(new Set(all).size).toBe(all.length);
  });

  it('covers every industry in stocks.json', () => {
    const industries = [...new Set(stocks.map((s) => s.sector))];
    const unmapped = industries.filter((i) => !sectorOf(i));
    expect(unmapped).toEqual([]);
  });
});