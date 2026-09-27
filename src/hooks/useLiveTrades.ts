import { useEffect, useRef, useState } from 'react';

export type LiveState = {
  prices: Record<string, number>;           // symbol → latest price
  status: 'connecting' | 'live' | 'delayed' | 'offline';
};

const FLUSH_MS = 1000;        // repaint at most once a second while streaming
const POLL_MS = 30_000;       // fallback refresh (the edge caches for 60s)

/**
 * Live prices for a handful of symbols.
 *
 * Primary: Finnhub's WebSocket, which ticks in real time but allows only one
 * connection per key, so only one viewer at a time can have it.
 * Fallback: our own /api/live route, cached at the edge, which works for
 * everyone at once but refreshes about once a minute.
 *
 * Components just read { prices, status } and don't know which is in use.
 */
export function useLiveTrades(symbols: string[]): LiveState {
  const [state, setState] = useState<LiveState>({ prices: {}, status: 'connecting' });

  // Trades arrive many times a second: buffer in a ref so they don't each render
  const buffer = useRef<Record<string, number>>({});
  const dirty = useRef(false);

  const key = symbols.join(',');   // a stable dependency for the effect

  useEffect(() => {
    if (key === '') return;

    const list = key.split(',');
    const token = import.meta.env.VITE_FINNHUB_STREAM_KEY;
    let socket: WebSocket | null = null;
    let closedByUs = false;
    let pollTimer: number | undefined;
    let polling = false;

    // --- fallback: ask our own server ---
    async function poll() {
      try {
        const res = await fetch(`/api/live?symbols=${encodeURIComponent(key)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.prices) {
          setState({ prices: data.prices, status: 'delayed' });
        }
      } catch {
        // Leave the last prices on screen rather than blanking them
      }
    }

    function startPolling() {
      if (polling) return;
      polling = true;
      poll();
      pollTimer = window.setInterval(poll, POLL_MS);
    }

    // --- primary: stream straight from Finnhub ---
    function connect() {
      if (!token) return startPolling();   // no streaming key configured

      socket = new WebSocket(`wss://ws.finnhub.io?token=${token}`);

      socket.onopen = () => {
        setState((prev) => ({ ...prev, status: 'live' }));
        for (const symbol of list) socket?.send(JSON.stringify({ type: 'subscribe', symbol }));
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type !== 'trade' || !Array.isArray(msg.data)) return;
          for (const trade of msg.data) {
            if (typeof trade.s === 'string' && typeof trade.p === 'number') {
              buffer.current[trade.s] = trade.p;
            }
          }
          dirty.current = true;
        } catch {
          // Not JSON: ignore
        }
      };

      socket.onerror = () => socket?.close();

      socket.onclose = () => {
        if (closedByUs) return;
        // Someone else already holds the one allowed connection, or the key is
        // rejected: stop trying and fall back instead of reconnect-thrashing
        startPolling();
      };
    }

    connect();

    const flush = window.setInterval(() => {
      if (!dirty.current) return;
      dirty.current = false;
      setState((prev) => ({ ...prev, prices: { ...prev.prices, ...buffer.current }, status: 'live' }));
    }, FLUSH_MS);

    return () => {
      closedByUs = true;
      window.clearInterval(flush);
      if (pollTimer) window.clearInterval(pollTimer);
      if (socket && socket.readyState === WebSocket.OPEN) {
        for (const symbol of list) socket.send(JSON.stringify({ type: 'unsubscribe', symbol }));
      }
      socket?.close();
    };
  }, [key]);

  return state;
}