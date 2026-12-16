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
  // Keeps showing the last data while new data loads, so nothing flashes.
  useEffect(() => { load(); return () => clearTimeout(timer.current); }, [load]);
  return { data, error, reload: load, setData };
}

// A spinner that only appears if loading takes long enough to notice.
export function useDelayed(ms = 300) {
  const [show, setShow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShow(true), ms); return () => clearTimeout(t); }, []);
  return show;
}
