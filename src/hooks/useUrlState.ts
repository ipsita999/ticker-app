import { useEffect, useState } from 'react';

export function useUrlState<T extends Record<string, string>>(defaults: T) {
  // Lazy initial state: this function runs ONCE, not on every render
  const [state, setState] = useState<T>(() => {
    const params = new URLSearchParams(window.location.search);
    const initial = { ...defaults };

    (Object.keys(defaults) as Array<keyof T>).forEach((key) => {
      const fromUrl = params.get(String(key));
      if (fromUrl !== null) {
        initial[key] = fromUrl as T[keyof T];
      }
    });

    return initial;
  });

  // Push state changes back into the URL
  useEffect(() => {
    const params = new URLSearchParams();

    Object.entries(state).forEach(([key, value]) => {
      if (value) params.set(key, String(value));
    });

    const query = params.toString();
    const url = query
      ? `${window.location.pathname}?${query}`
      : window.location.pathname;

    window.history.replaceState(null, '', url);
  }, [state]);

  return [state, setState] as const;
}