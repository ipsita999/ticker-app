import {useQuote} from '../hooks/useQuote';
import { formatPrice, formatPercent, isPositive } from '../lib/format';

interface QuoteCardProps {
    symbol: string;
    name: string;
}

export function QuoteCard({ symbol, name} : QuoteCardProps) {
    const quote = useQuote(symbol);

    if (quote.status === 'loading') {
        return <div className="card">Loading {symbol}...</div>;
    }

    if (quote.status === 'error') {
        return <div className="card">{quote.message}</div>;
    }
    
    const {price, changePercent} = quote.data;
    
    // Finnhub returns nulls/zeros for symbols it doesn't recognize
    if (changePercent == null || price == null) {
    return <div className="card">No data for {symbol}</div>;
    }

    const up = isPositive(changePercent);

    return (
        <div className="card">
            <div className="card-head">
                <span className='symbol'>{symbol}</span>
                <span className={up ? 'up' : 'down'}>
                    {/* The arrow is not decoration — see Phase 5 */}
                    <span aria-hidden="true">{up ? '▲' : '▼'}</span>{' '}
                    {formatPercent(changePercent)}
                </span>
            </div>
           <div className='name'>{name}</div>
           <div className="price">{formatPrice(price)}</div> 
        </div>
    );
}

