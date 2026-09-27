import { useEffect, useRef, useState } from 'react';
import { formatPrice } from '../lib/format';
import { Change } from './Change';

type LivePriceProps = {
  price: number;
  changePercent: number;
};

// Price + change, with a brief green/red flash whenever the price moves
export function LivePrice({ price, changePercent }: LivePriceProps) {
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);
  const previous = useRef(price);

  useEffect(() => {
    if (price === previous.current) return;
    setFlash(price > previous.current ? 'up' : 'down');
    previous.current = price;
    const timer = window.setTimeout(() => setFlash(null), 700);
    return () => window.clearTimeout(timer);
  }, [price]);

    return (
    <span className={flash ? `quote flash-${flash}` : 'quote'}>
      <span className="quote-price num">{formatPrice(price)}</span>
      <Change value={changePercent} />
    </span>
  );
}