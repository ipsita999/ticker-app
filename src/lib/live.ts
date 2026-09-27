import type { Stock } from '../types';

/**
 * Combines a stock's stored snapshot with a live traded price.
 *
 * The snapshot has price and changePercent but not yesterday's close, so we
 * work it back out: price = prevClose * (1 + pct/100), therefore
 * prevClose = price / (1 + pct/100). Then today's change is measured
 * against that, exactly as an exchange would.
 */
export function liveQuote(stock: Stock, livePrice?: number): { price: number; changePercent: number } {
  if (livePrice == null || livePrice <= 0) {
    return { price: stock.price, changePercent: stock.changePercent };
  }

  const factor = 1 + stock.changePercent / 100;
  const prevClose = factor > 0 ? stock.price / factor : 0;
  if (prevClose <= 0) return { price: livePrice, changePercent: stock.changePercent };

  return {
    price: livePrice,
    changePercent: ((livePrice - prevClose) / prevClose) * 100,
  };
}