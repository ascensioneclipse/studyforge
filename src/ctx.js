import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { api } from './api.js';

export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

// Loads data from the API, and keeps polling while `poll(data)` says something is still being made.
export function useLoad(url, { poll } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const timer = useRef();
  const load = useCallback(async () => {
    clearTimeout(timer.current);
    if (!url) return;
    try {
      const d = await api.get(url);
      setData(d); setError('');
      if (poll && poll(d)) timer.current = setTimeout(load, 2500);
    } catch (e) { setError(e.message); }
  }, [url]);
  useEffect(() => { setData(null); load(); return () => clearTimeout(timer.current); }, [load]);
  return { data, error, reload: load, setData };
}
