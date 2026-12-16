// Natural voices (Kokoro) for English, generated on this device in a worker.
export const NATURAL_VOICES = [
  ['af_heart', 'Heart (US, female)'], ['af_bella', 'Bella (US, female)'], ['af_nicole', 'Nicole (US, female, soft)'],
  ['am_michael', 'Michael (US, male)'], ['am_fenrir', 'Fenrir (US, male)'], ['am_puck', 'Puck (US, male, lively)'],
  ['bf_emma', 'Emma (UK, female)'], ['bf_isabella', 'Isabella (UK, female)'], ['bm_george', 'George (UK, male)'], ['bm_fable', 'Fable (UK, male)'],
];

let worker = null, seq = 0, ready = false, failed = '';
const waiting = new Map();
const listeners = new Set();
export const naturalState = () => ({ ready, failed, loading: !!worker && !ready && !failed });
export const onNaturalProgress = fn => { listeners.add(fn); return () => listeners.delete(fn); };

function call(msg) {
  if (!worker) {
    worker = new Worker(new URL('./kokoro.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') { listeners.forEach(f => f(data)); return; }
      const w = waiting.get(data.id);
      if (!w) return;
      waiting.delete(data.id);
      if (data.type === 'error') w.reject(new Error(data.message)); else w.resolve(data);
    };
    worker.onerror = e => { failed = e.message || 'The voice model could not start.'; for (const w of waiting.values()) w.reject(new Error(failed)); waiting.clear(); };
  }
  const id = ++seq;
  return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); worker.postMessage({ ...msg, id }); });
}

export async function loadNatural() {
  try { await call({ type: 'load' }); ready = true; failed = ''; listeners.forEach(f => f({ done: true })); }
  catch (e) { failed = e.message; listeners.forEach(f => f({ error: failed })); throw e; }
}

// A few recent lines are kept so that prefetching the next line makes it play without a gap.
const cache = new Map();
export function naturalAudio(text, voice, speed = 1) {
  const key = `${voice}|${speed}|${text}`;
  if (!cache.has(key)) {
    cache.set(key, call({ type: 'speak', text, voice, speed }).then(d => new Blob([d.buffer], { type: 'audio/wav' })));
    cache.get(key).catch(() => cache.delete(key));
    if (cache.size > 24) cache.delete(cache.keys().next().value);
  }
  return cache.get(key);
}
