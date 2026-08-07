export function formatPrice(value: number): string {
    return new Intl.NumberFormat( 'en-US', {
        style: 'currency',
        currency: 'USD',   
    }).format(value);
}

export function formatPercent(value: number): string {
    const sign = value >= 0 ? '+' : '';
    return `${sign}${value.toFixed(2)}%`;
}

export function isPositive(value: number): boolean {
    return value >+ 0;
}