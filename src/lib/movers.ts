import type { Quote } from '../types';

export function sortByAbsoluteChange(quotes: Quote[]): Quote[] {
    return [...quotes].sort(
        (a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent)
    );
}

export function topMovers(quotes: Quote[], limit = 6): Quote[] {
    return sortByAbsoluteChange(quotes).slice(0, limit);
}


