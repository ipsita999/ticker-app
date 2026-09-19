import type { Stock } from '../types';
import { formatPrice } from '../lib/format';
import { cleanName } from '../lib/describeResults';
import { Change } from './Change';

type MoverCardProps = {
  title: string;
  tone: 'up' | 'down';
  stocks: Stock[];
  onSelect: (symbol: string) => void;
};

function MoverCard({ title, tone, stocks, onSelect }: MoverCardProps) {
  return (
    <div className="movers-card">
      <h3 className={`movers-title movers-title-${tone}`}>{title}</h3>
      {stocks.length === 0 ? (
        <p className="movers-empty">None right now.</p>
      ) : (
        <ul className="movers-list">
          {stocks.map((s) => (
            <li key={s.symbol}>
              <button type="button" className="mover-row" onClick={() => onSelect(s.symbol)}>
                <span className="mover-ticker">{s.symbol}</span>
                <span className="mover-name">{cleanName(s.name)}</span>
                <span className="mover-price num">{formatPrice(s.price)}</span>
                <Change value={s.changePercent} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type MoversProps = {
  gainers: Stock[];
  losers: Stock[];
  asOf: string;
  onSelect: (symbol: string) => void;
};

export function Movers({ gainers, losers, asOf, onSelect }: MoversProps) {
  return (
    <section className="section" aria-labelledby="movers-heading">
      <div className="section-head">
        <h2 id="movers-heading" className="section-title">Today's biggest tickers</h2>
        {asOf && <span className="section-meta">Prices as of {asOf}</span>}
      </div>
      <div className="movers">
        <MoverCard title="Gainers" tone="up" stocks={gainers} onSelect={onSelect} />
        <MoverCard title="Losers" tone="down" stocks={losers} onSelect={onSelect} />
      </div>
    </section>
  );
}