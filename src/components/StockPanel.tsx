import { useEffect, useRef } from 'react';
import type { Stock } from '../types';
import { formatPrice } from '../lib/format';
import { cleanName } from '../lib/describeResults';
import { Change } from './Change';

type StockPanelProps = {
  symbol: string;
  stock: Stock | null;      // null while an on-demand lookup is still loading
  explanation: string;
  explaining: boolean;
  onClose: () => void;
};

export function StockPanel({ symbol, stock, explanation, explaining, onClose }: StockPanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  // Escape closes the panel, wherever focus happens to be
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Move focus into the panel when it opens, so keyboard users land here
  useEffect(() => {
    closeRef.current?.focus();
  }, [symbol]);

  return (
    <aside className="stock-panel" aria-label={`${symbol} details`}>
      <div className="panel-head">
        <div className="panel-title">
          <span className="panel-ticker">{symbol}</span>
          {stock && <h2 className="panel-name">{cleanName(stock.name)}</h2>}
        </div>
        <button
          ref={closeRef}
          type="button"
          className="panel-close"
          aria-label="Close details"
          onClick={onClose}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M2 2L12 12M12 2L2 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {stock && (
        <div className="panel-quote">
          <span className="panel-price num">{formatPrice(stock.price)}</span>
          <Change value={stock.changePercent} />
        </div>
      )}

      <section className="panel-section" aria-labelledby="panel-why">
        <h3 id="panel-why" className="panel-section-title">Why it's moving</h3>
        <p aria-live="polite" translate="no" className="panel-body">
          {explaining && explanation === '' ? 'Thinking…' : explanation}
          {explaining && explanation !== '' && <span aria-hidden="true">▌</span>}
        </p>
      </section>
    </aside>
  );
}