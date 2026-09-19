// Groups Finnhub's fine-grained industry labels into broad, plain-English
// sectors, modeled on the standard 11-sector market classification.
export const SECTORS = {
  technology:    { name: 'Technology', industries: ['Technology', 'Semiconductors', 'Electrical Equipment'] },
  communication: { name: 'Communication & media', industries: ['Media', 'Communications', 'Telecommunication'] },
  financials:    { name: 'Financials', industries: ['Financial Services', 'Banking', 'Insurance'] },
  healthcare:    { name: 'Healthcare', industries: ['Health Care', 'Pharmaceuticals', 'Biotechnology', 'Life Sciences Tools & Services'] },
  consumer:      { name: 'Consumer (shopping & leisure)', industries: ['Retail', 'Automobiles', 'Hotels, Restaurants & Leisure', 'Textiles, Apparel & Luxury Goods'] },
  staples:       { name: 'Consumer staples', industries: ['Consumer products', 'Beverages', 'Food Products', 'Tobacco'] },
  industrials:   { name: 'Industrials', industries: ['Machinery', 'Aerospace & Defense', 'Road & Rail', 'Industrial Conglomerates', 'Professional Services', 'Commercial Services & Supplies'] },
  energy:        { name: 'Energy', industries: ['Energy'] },
  utilities:     { name: 'Utilities', industries: ['Utilities'] },
  materials:     { name: 'Materials', industries: ['Chemicals', 'Metals & Mining'] },
  realEstate:    { name: 'Real estate', industries: ['Real Estate'] },
} as const;

export type SectorKey = keyof typeof SECTORS;
export const SECTOR_KEYS = Object.keys(SECTORS) as SectorKey[];

// Reverse lookup, built once when the module loads: "Semiconductors" → "technology"
const INDUSTRY_TO_SECTOR = new Map<string, SectorKey>();
for (const key of SECTOR_KEYS) {
  for (const industry of SECTORS[key].industries) {
    INDUSTRY_TO_SECTOR.set(industry, key);
  }
}

export function sectorOf(industry: string): SectorKey | undefined {
  return INDUSTRY_TO_SECTOR.get(industry);
}