// Calls any OpenAI-compatible API straight from the browser, with the key saved in this browser.
// For zero data leaving your computer, use a local model (Ollama, LM Studio).
import { getSetting, get, put } from './db.js';

export const AI_DEFAULTS = {
  llm_base_url: 'http://localhost:11434/v1', llm_api_key: '', llm_model: 'llama3.1', vision_model: '',
  audio_base_url: '', audio_api_key: '', tts_model: '', tts_voice_a: 'alloy', tts_voice_b: 'nova', stt_model: '',
};
let cache = null;
export async function aiSettings() {
  if (!cache) cache = { ...AI_DEFAULTS, ...(await getSetting('ai', {})) };
  return cache;
}
export function resetAiCache() { cache = null; }
export async function aiConfig() {
  const s = await aiSettings();
  return {
    baseUrl: (s.llm_base_url || AI_DEFAULTS.llm_base_url).replace(/\/+$/, ''), apiKey: s.llm_api_key, model: s.llm_model || AI_DEFAULTS.llm_model,
    visionModel: s.vision_model, audioBaseUrl: (s.audio_base_url || '').replace(/\/+$/, ''), audioApiKey: s.audio_api_key,
    ttsModel: s.tts_model, ttsVoiceA: s.tts_voice_a || 'alloy', ttsVoiceB: s.tts_voice_b || 'nova', sttModel: s.stt_model,
  };
}
export const isLocal = url => /\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|192\.168\.|10\.)/.test(url);

function headers(key) {
  const h = { 'Content-Type': 'application/json' };
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}
async function post(url, key, body) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: headers(key), body: JSON.stringify(body) });
  } catch {
    throw new Error(`Could not reach the AI model at ${new URL(url).host}. Check the address in Settings${isLocal(url) ? ', and that Ollama is running with OLLAMA_ORIGINS set (see Settings)' : ', and that this provider allows browser requests'}.`);
  }
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(`The AI provider answered ${res.status}: ${t.slice(0, 300)}`);
  }
  return res;
}

export async function chat(messages, { model, temperature = 0.4, json = false, maxTokens } = {}) {
  const c = await aiConfig();
  const body = { model: model || c.model, messages, temperature };
  if (maxTokens) body.max_tokens = maxTokens;
  if (json) body.response_format = { type: 'json_object' };
  let res;
  try {
    res = await post(`${c.baseUrl}/chat/completions`, c.apiKey, body);
  } catch (e) {
    if (json && /response_format|json_object| 400/.test(e.message)) {
      delete body.response_format;
      res = await post(`${c.baseUrl}/chat/completions`, c.apiKey, body);
    } else throw e;
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? '';
}

export function parseJSON(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  for (const candidate of [text, fenced].filter(Boolean)) {
    try { return JSON.parse(candidate); } catch {}
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) { try { return JSON.parse(candidate.slice(start, end + 1)); } catch {} }
  }
  throw new Error('The AI model did not return valid JSON. Try again, or pick a stronger model in Settings.');
}

export async function chatJSON(system, user, opts = {}) {
  const messages = [
    { role: 'system', content: system + '\n\nReply with one JSON object only. No prose, no code fences.' },
    { role: 'user', content: user },
  ];
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    const out = await chat(messages, { ...opts, json: true });
    try { return parseJSON(out); } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

export async function chatStream(messages, onToken, { model, temperature = 0.5, signal } = {}) {
  const c = await aiConfig();
  const res = await post(`${c.baseUrl}/chat/completions`, c.apiKey, { model: model || c.model, messages, temperature, stream: true });
  if (!(res.headers.get('content-type') || '').includes('event-stream')) {
    const text = (await res.json()).choices?.[0]?.message?.content ?? '';
    onToken(text);
    return text;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '', full = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return full;
      try {
        const delta = JSON.parse(payload).choices?.[0]?.delta?.content;
        if (delta) { full += delta; onToken(delta); }
      } catch {}
    }
  }
  return full;
}

// images: [{ dataUrl }]
export async function readImages(images, instruction) {
  const c = await aiConfig();
  const content = [{ type: 'text', text: instruction }, ...images.map(i => ({ type: 'image_url', image_url: { url: i.dataUrl } }))];
  return chat([{ role: 'user', content }], { model: c.visionModel || c.model, temperature: 0 });
}

async function audioEndpoint() {
  const c = await aiConfig();
  return { base: c.audioBaseUrl || c.baseUrl, key: c.audioBaseUrl ? c.audioApiKey : c.apiKey, c };
}

// Speech from the AI provider, cached in this browser so the same line is never made twice.
export async function tts(text, which = 'A') {
  const { base, key, c } = await audioEndpoint();
  const voice = which === 'B' ? c.ttsVoiceB : c.ttsVoiceA;
  const cacheKey = `${c.ttsModel}|${voice}|${text}`;
  const hit = await get('audio', cacheKey);
  if (hit) return hit;
  const res = await post(`${base}/audio/speech`, key, { model: c.ttsModel, input: text.slice(0, 4000), voice, response_format: 'mp3' });
  const blob = await res.blob();
  put('audio', blob, cacheKey).catch(() => {});
  return blob;
}

export async function stt(blob, filename = 'audio.wav') {
  const { base, key, c } = await audioEndpoint();
  const form = new FormData();
  form.append('file', blob, filename);
  form.append('model', c.sttModel);
  const res = await fetch(`${base}/audio/transcriptions`, { method: 'POST', headers: key ? { Authorization: `Bearer ${key}` } : {}, body: form });
  if (!res.ok) throw new Error(`Transcription failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return (await res.json()).text || '';
}
