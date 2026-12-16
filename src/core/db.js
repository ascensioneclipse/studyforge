// All data lives in this browser's IndexedDB. Nothing is sent to any StudyForge server.
const DB_NAME = 'studyforge';
const STORES = ['settings', 'sources', 'items', 'chats', 'messages', 'exams', 'steps', 'activity', 'papers', 'audio'];
let dbp;

function open() {
  if (!dbp) dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      for (const s of STORES) {
        if (r.result.objectStoreNames.contains(s)) continue;
        const keyless = s === 'settings' || s === 'activity' || s === 'audio';
        r.result.createObjectStore(s, keyless ? undefined : { keyPath: 'id', autoIncrement: true });
      }
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
  });
}
export const all = store => tx(store, 'readonly', s => s.getAll());
export const get = (store, key) => tx(store, 'readonly', s => s.get(isNaN(key) ? key : Number(key)));
export const add = (store, obj) => tx(store, 'readwrite', s => s.add({ created_at: new Date().toISOString(), ...obj }));
export const put = (store, obj, key) => tx(store, 'readwrite', s => (key === undefined ? s.put(obj) : s.put(obj, key)));
export const del = (store, key) => tx(store, 'readwrite', s => s.delete(isNaN(key) ? key : Number(key)));
export const keys = store => tx(store, 'readonly', s => s.getAllKeys());
export async function update(store, id, patch) {
  const cur = await get(store, id);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  await put(store, next);
  return next;
}

export async function getSetting(key, fallback) {
  const v = await get('settings', key);
  return v === undefined ? fallback : v;
}
export const setSetting = (key, value) => put('settings', value, key);

export async function exportAll() {
  const out = { app: 'studyforge', version: 1, exported_at: new Date().toISOString(), data: {} };
  for (const s of STORES) {
    if (s === 'audio') continue; // cached speech can be made again
    const ks = await keys(s);
    const vs = await all(s);
    out.data[s] = s === 'settings' || s === 'activity' ? ks.map((k, i) => [k, vs[i]]) : vs;
  }
  return out;
}
export async function importAll(dump) {
  if (dump?.app !== 'studyforge') throw new Error('That file is not a StudyForge backup.');
  await wipe();
  for (const [s, rows] of Object.entries(dump.data || {})) {
    if (!STORES.includes(s)) continue;
    for (const r of rows) await (Array.isArray(r) ? put(s, r[1], r[0]) : put(s, r));
  }
}
export async function wipe() {
  for (const s of STORES) await tx(s, 'readwrite', st => st.clear());
}

export function localDay(d = new Date()) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export const today = () => localDay();
export function addDays(day, n) {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return localDay(d);
}
export const markActive = () => put('activity', true, today());
export async function streak() {
  const days = new Set(await keys('activity'));
  let d = today();
  if (!days.has(d)) d = addDays(d, -1);
  let n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
