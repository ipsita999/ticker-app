export interface FinnhubQuote {
  c: number;
  d: number;
  dp: number;
  h: number;
  l: number;
  o: number;
  pc: number;
  t: number;
}


export interface Quote {
    symbol: string;
    price: number;
    change: number;
    changePercent: number;
}


export interface StockSymbol {
    symbol: string;
    description: string;
}

// One entry in src/data/stocks.json (built by scripts/build-stocks.mjs)
export interface Stock {
  symbol: string;
  name: string;
  sector: string;        // Finnhub's industry label, e.g. "Semiconductors"
  marketCap: number;     // in millions of USD, as Finnhub reports it
  price: number;
  changePercent: number;
  lastUpdated: string;   // ISO timestamp
}

// A question clicked in the sidebar. `id` changes on every click,
// so asking the same question twice still counts as a new request.
export type AskRequest = { text: string; id: number };