// One-click connection to OpenRouter (OAuth PKCE): the student signs in there, approves StudyForge,
// and this browser receives an API key. No StudyForge server takes part, and no key is copied by hand.
import { setSetting, getSetting } from './db.js';
import { resetAiCache } from './llm.js';
import { Capacitor } from '@capacitor/core';

// In the Android app, sign-in happens in the phone's browser (Google sign-in refuses app web views).
// OpenRouter sends the browser to the hosted site, which hands the code back to the app (see main.jsx).
const native = Capacitor.isNativePlatform();
export const PUBLIC_URL = import.meta.env.VITE_PUBLIC_URL || 'https://ascensioneclipse.github.io/studyforge/';
const store = () => (native ? localStorage : sessionStorage);

const BASE = 'https://openrouter.ai/api/v1';
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomString = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

export async function startOpenRouterConnect() {
  const verifier = randomString();
  const state = randomString();
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  store().setItem('sf_or_pkce', JSON.stringify({ verifier, state, back: location.pathname }));
  const callback = native ? `${PUBLIC_URL}?app=1` : `${location.origin}${import.meta.env.BASE_URL}`;
  const q = new URLSearchParams({ callback_url: callback, code_challenge: challenge, code_challenge_method: 'S256', state, key_label: native ? 'StudyForge Android' : 'StudyForge' });
  const url = `https://openrouter.ai/auth?${q}`;
  if (native) {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url });
  } else location.href = url;
}

// Ranks the free models (and free ones that can read photos), since prices and names change often.
// The ones from big, busy providers go last: their free tiers are rate-limited the most.
export async function rankFree(key) {
  const res = await fetch(`${BASE}/models`, { headers: key ? { Authorization: `Bearer ${key}` } : {} });
  const models = (await res.json()).data || [];
  // Only chat models: text in, text out. Music, image and speech models are free too, but can't answer questions.
  const textOut = m => {
    const out = m.architecture?.output_modalities;
    if (Array.isArray(out)) return out.length === 1 && out[0] === 'text';
    const mod = m.architecture?.modality;
    return !mod || /->text$/.test(mod);
  };
  const textIn = m => !Array.isArray(m.architecture?.input_modalities) || m.architecture.input_modalities.includes('text');
  const NOT_CHAT = /lyria|music|audio|tts|whisper|embed|image-gen|flux|stable-diffusion|veo|sora|imagen|rerank|guard/i;
  const free = models.filter(m => Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0
    && !m.id.startsWith('openrouter/') && textOut(m) && textIn(m) && !NOT_CHAT.test(m.id));
  const PREFER = ['deepseek', 'llama-3.3-70b', 'llama-4', 'qwen3', 'qwen', 'gpt-oss', 'mistral', 'glm', 'kimi', 'gemini', 'gemma'];
  const rank = m => {
    const p = PREFER.findIndex(x => m.id.toLowerCase().includes(x));
    const small = /\b(0\.5|1|1\.5|2|3|4)b\b|mini|tiny|nano/i.test(m.id) ? 1 : 0;
    return [small, p < 0 ? 99 : p, -(m.context_length || 0)];
  };
  const sort = list => list.slice().sort((a, b) => { const x = rank(a), y = rank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
  return {
    text: sort(free.filter(m => (m.context_length || 0) >= 16000)).map(m => m.id),
    vision: sort(free.filter(m => (m.architecture?.input_modalities || []).includes('image'))).map(m => m.id),
    count: free.length,
  };
}

export async function chooseModels(key) {
  const r = await rankFree(key);
  return { model: r.text[0] || 'openrouter/auto', vision: r.vision[0] || '', freeCount: r.count };
}

// Finishes the sign-in when OpenRouter sends the student back with ?code=… . Returns a message for the page, or null.
export async function finishOpenRouterConnect(params = new URLSearchParams(location.search)) {
  const code = params.get('code');
  const saved = JSON.parse(store().getItem('sf_or_pkce') || 'null');
  if (!code || !saved) return null;
  store().removeItem('sf_or_pkce');
  if (location.search) history.replaceState(null, '', location.pathname);
  if (params.get('state') && params.get('state') !== saved.state) return { ok: false, text: 'That sign-in did not match. Try connecting again.' };
  const res = await fetch(`${BASE}/auth/keys`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, code_verifier: saved.verifier, code_challenge_method: 'S256' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.key) return { ok: false, text: `OpenRouter did not give a key (${data.error?.message || res.status}). Try connecting again.` };
  let models = { model: 'openrouter/auto', vision: '', freeCount: 0 };
  try { models = await chooseModels(data.key); } catch {}
  const cur = await getSetting('ai', {});
  await setSetting('ai', { ...cur, llm_base_url: BASE, llm_api_key: data.key, llm_model: models.model, vision_model: models.vision, read_chars: '' });
  resetAiCache();
  return { ok: true, text: models.freeCount ? `Connected to OpenRouter. Using the free model ${models.model}.` : 'Connected to OpenRouter.' };
}

// Lists models from any OpenAI-compatible provider, for the model picker in Settings.
export async function listModels(baseUrl, key) {
  const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/models`, { headers: key ? { Authorization: `Bearer ${key}` } : {} });
  if (!res.ok) throw new Error(`The provider answered ${res.status}`);
  const data = (await res.json()).data || [];
  return data.map(m => ({ id: m.id, free: m.pricing ? Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0 : false })).sort((a, b) => b.free - a.free || a.id.localeCompare(b.id));
}
