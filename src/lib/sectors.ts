// Groups Finnhub's fine-grained industry labels into broad, plain-English
// sectors, modeled on the standard 11-sector market classification.
export const SECTORS = {
    technology: { name: 'Technology', short: 'tech', industries: ['Technology', 'Semiconductors', 'Electrical Equipment'] },
    communication: { name: 'Communication & media', short: 'communication and media', industries: ['Media', 'Communications', 'Telecommunication'] },
    financials: { name: 'Financials', short: 'financial', industries: ['Financial Services', 'Banking', 'Insurance'] },
    healthcare: { name: 'Healthcare', short: 'healthcare', industries: ['Health Care', 'Pharmaceuticals', 'Biotechnology', 'Life Sciences Tools & Services'] },
    consumer: { name: 'Consumer (shopping & leisure)', short: 'consumer', industries: ['Retail', 'Automobiles', 'Hotels, Restaurants & Leisure', 'Textiles, Apparel & Luxury Goods', 'Distributors', 'Auto Components', 'Leisure Products', 'Diversified Consumer Services'] },

    staples: { name: 'Consumer staples', short: 'consumer staples', industries: ['Consumer products', 'Beverages', 'Food Products', 'Tobacco'] },
    industrials: { name: 'Industrials', short: 'industrial', industries: ['Machinery', 'Aerospace & Defense', 'Road & Rail', 'Industrial Conglomerates', 'Professional Services', 'Commercial Services & Supplies', 'Building', 'Construction', 'Logistics & Transportation', 'Trading Companies & Distributors', 'Airlines', 'Marine'] },
    energy: { name: 'Energy', short: 'energy', industries: ['Energy'] },
    utilities: { name: 'Utilities', short: 'utility', industries: ['Utilities'] },
    materials: { name: 'Materials', short: 'materials', industries: ['Chemicals', 'Metals & Mining', 'Packaging', 'Paper & Forest'] },
    realEstate: { name: 'Real estate', short: 'real estate', industries: ['Real Estate'] },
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

// Every Finnhub industry label we know about, derived from the groups above
export const INDUSTRIES = SECTOR_KEYS.flatMap((key) => [...SECTORS[key].industries]);