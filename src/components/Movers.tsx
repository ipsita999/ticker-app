import type { Stock } from '../types';
import { cleanName } from '../lib/describeResults';
import { liveQuote } from '../lib/live';
import { LivePrice } from './LivePrice';
import type { LiveState } from '../hooks/useLiveTrades';

type MoverCardProps = {
    title: string;
    tone: 'up' | 'down';
    stocks: Stock[];
    live: Record<string, number>;
    onSelect: (symbol: string) => void;
};

function MoverCard({ title, tone, stocks, live, onSelect }: MoverCardProps) {
    return (
        <div className="movers-card">
            <h3 className={`movers-title movers-title-${tone}`}>{title}</h3>
            {stocks.length === 0 ? (
                <p className="movers-empty">None right now.</p>
            ) : (
                <ul className="movers-list">
                    {stocks.map((s) => {
                        const quote = liveQuote(s, live[s.symbol]);
                        return (
                            <li key={s.symbol}>
                                <button type="button" className="mover-row" onClick={() => onSelect(s.symbol)}>
                                    <span className="mover-ticker">{s.symbol}</span>
                                    <span className="mover-name">{cleanName(s.name)}</span>
                                    <LivePrice price={quote.price} changePercent={quote.changePercent} />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}

type MoversProps = {
    gainers: Stock[];
    losers: Stock[];
    asOf: string;
    live: LiveState;
    onSelect: (symbol: string) => void;
};

export function Movers({ gainers, losers, asOf, live, onSelect }: MoversProps) {
    // "Live" only once a trade has actually arrived: outside market hours the
    // socket connects fine but nothing trades, and claiming "live" would be a lie
    const isLive = live.status === 'live' && Object.keys(live.prices).length > 0;
    const isDelayed = live.status === 'delayed' && Object.keys(live.prices).length > 0;
    return (
        <section className="section" aria-labelledby="movers-heading">
            <div className="section-head">
                <h2 id="movers-heading" className="section-title">Today's biggest tickers</h2>
                {isLive ? (
                    <span className="section-meta live-label">
                        <span className="live-dot" aria-hidden="true" />
                        Live prices
                    </span>
                ) : isDelayed ? (
                    <span className="section-meta">Prices update every minute</span>
                ) : (
                    asOf && <span className="section-meta">Prices as of {asOf}</span>
                )}
            </div>
            <div className="movers">
                <MoverCard title="Gainers" tone="up" stocks={gainers} live={live.prices} onSelect={onSelect} />
                <MoverCard title="Losers" tone="down" stocks={losers} live={live.prices} onSelect={onSelect} />
            </div>
        </section>
    );
}