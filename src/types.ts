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