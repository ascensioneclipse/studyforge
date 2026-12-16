// Calls any OpenAI-compatible API straight from the browser, with the key saved in this browser.
// For zero data leaving your computer, use a local model (Ollama, LM Studio).
import { getSetting, get, put } from './db.js';

export const AI_DEFAULTS = {
  llm_base_url: 'http://localhost:11434/v1', llm_api_key: '', llm_model: 'llama3.1', vision_model: '',
  audio_base_url: '', audio_api_key: '', tts_model: '', tts_voice_a: 'alloy', tts_voice_b: 'nova', stt_model: '', read_chars: '',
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
    ttsModel: s.tts_model, readChars: Number(s.read_chars) || (isLocal(s.llm_base_url || AI_DEFAULTS.llm_base_url) ? 12000 : 40000), ttsVoiceA: s.tts_voice_a || 'alloy', ttsVoiceB: s.tts_voice_b || 'nova', sttModel: s.stt_model,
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
    const err = new Error(friendlyError(res.status, t));
    err.status = res.status;
    err.raw = t;
    throw err;
  }
  return res;
}

// Turns a provider's error into a sentence a student can act on.
function friendlyError(status, text) {
  let msg = '';
  try { const j = JSON.parse(text); msg = j.error?.metadata?.raw || j.error?.message || j.message || ''; } catch { msg = text; }
  msg = String(msg).slice(0, 200);
  if (/data policy|privacy|training|guardrail/i.test(msg)) return 'OpenRouter is blocking free models for your account. Open openrouter.ai/settings/privacy, turn on the setting that allows free models (training/logging on free endpoints), then try again.';
  if (status === 429) return 'The AI model is busy right now (too many requests). Wait a minute and try again, or pick another model in Settings.';
  if (status === 401 || status === 403) return 'The AI provider did not accept your key. Connect again in Settings.';
  if (status === 402) return 'Your AI account has run out of credit. Pick a free model in Settings, or add credit with your provider.';
  if (status >= 500) return 'The AI provider is having trouble right now. Try again in a minute.';
  return `The AI provider answered ${status}${msg ? `: ${msg}` : ''}`;
}

// Free OpenRouter models are often busy. When one is, quietly try other free models.
const isOpenRouter = url => /openrouter\.ai/.test(url);
const isFree = id => /:free$/.test(id || '') || id === 'openrouter/free';
const RETRYABLE = e => [400, 404, 408, 422, 429, 500, 502, 503, 504].includes(e.status);
let freeList = null;      // ranked free models, fetched once per visit
let working = {};         // the model that last worked, per kind (text / vision)
let busyUntil = {};       // model id -> time it was rate-limited until
async function freeModels(c, vision) {
  if (!freeList) {
    try {
      const { rankFree } = await import('./openrouter.js');
      freeList = await rankFree(c.apiKey);
    } catch { freeList = { text: [], vision: [] }; }
  }
  return vision ? freeList.vision : freeList.text;
}
// A busy model is skipped for a minute; one that can't do chat at all, for the rest of the visit.
const pause = e => [400, 404, 422].includes(e.status) ? 864e5 : 6e4;
const hasImages = messages => messages.some(m => Array.isArray(m.content) && m.content.some(p => p.type === 'image_url'));

async function send(c, body) {
  const url = `${c.baseUrl}/chat/completions`;
  if (!isOpenRouter(c.baseUrl) || !isFree(body.model)) return post(url, c.apiKey, body);
  const kind = hasImages(body.messages) ? 'vision' : 'text';
  const now = Date.now();
  const first = working[kind] && working[kind] !== body.model && !(busyUntil[working[kind]] > now) ? working[kind] : body.model;
  const tried = new Set();
  let lastErr;
  const attempt = async model => {
    tried.add(model);
    const res = await post(url, c.apiKey, { ...body, model });
    working[kind] = model;
    return res;
  };
  try { return await attempt(first); } catch (e) { if (!RETRYABLE(e)) throw e; lastErr = e; busyUntil[first] = Date.now() + pause(e); }
  const others = (await freeModels(c, kind === 'vision')).filter(m => !tried.has(m) && !(busyUntil[m] > Date.now()));
  if (!tried.has(body.model) && !(busyUntil[body.model] > Date.now())) others.unshift(body.model);
  const list = others.slice(0, 5);
  // OpenRouter's own router for free models, as a last resort.
  if (!tried.has('openrouter/free') && !(busyUntil['openrouter/free'] > Date.now())) list.push('openrouter/free');
  const errors = [];
  for (const model of list) {
    try { return await attempt(model); } catch (e) {
      if (!RETRYABLE(e)) throw e;
      lastErr = e; errors.push(e); busyUntil[model] = Date.now() + pause(e);
    }
  }
  const policy = errors.find(e => /data policy|privacy/i.test(e.raw || ''));
  if (policy) throw new Error(policy.message);
  if (lastErr?.status === 429) throw new Error('All the free AI models are busy right now. Wait a minute and try again. For no limits, add your own key in Settings (a free Gemini or Groq key works).');
  if (lastErr?.status === 400 || lastErr?.status === 422) throw new Error('None of the free AI models could answer that right now. Try again in a minute, or pick a model in Settings.');
  throw lastErr;
}

export async function chat(messages, { model, temperature = 0.4, json = false, maxTokens } = {}) {
  const c = await aiConfig();
  const body = { model: model || c.model, messages, temperature };
  if (maxTokens) body.max_tokens = maxTokens;
  // Free OpenRouter models often lack JSON mode; the reply is repaired and parsed anyway.
  if (json && !(isOpenRouter(c.baseUrl) && isFree(body.model))) body.response_format = { type: 'json_object' };
  let res;
  try {
    res = await send(c, body);
  } catch (e) {
    if (json && e.status === 400) {
      delete body.response_format;
      res = await send(c, body);
    } else throw e;
  }
  const data = await res.json();
  if (data.error) throw new Error(friendlyError(data.error.code || 500, JSON.stringify(data)));
  return data.choices?.[0]?.message?.content ?? '';
}

// LaTeX commands that start with a letter JSON treats as an escape (\f, \b, \n, \r, \t):
// a model writing "\frac" in JSON means the LaTeX command, not a form feed followed by "rac".
const LATEX_WORDS = /^(frac|dfrac|tfrac|beta|bar|binom|boxed|bf|big|bigl|bigr|bigg|times|theta|text|textbf|textit|tan|tanh|tau|to|top|triangle|tilde|therefore|nabla|neq|ne|nu|not|neg|newline|rho|right|rightarrow|Rightarrow|rightleftharpoons|rightharpoonup|rangle|rm|rceil|rfloor|forall|flat|bot|bullet|backslash)(?![a-zA-Z])/;

// Fixes backslashes inside JSON strings one character at a time, so already-correct escapes stay as they are.
function fixBackslashes(t) {
  let out = '', inStr = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (!inStr) { if (c === '"') inStr = true; out += c; continue; }
    if (c === '"') { inStr = false; out += c; continue; }
    if (c === '\n') { out += '\\n'; continue; }
    if (c === '\r') continue;
    if (c === '\t') { out += '\\t'; continue; }
    if (c !== '\\') { out += c; continue; }
    const n = t[i + 1];
    if (n === '\\' || n === '"' || n === '/') { out += c + n; i++; continue; }
    if (n === 'u' && /^[0-9a-fA-F]{4}/.test(t.slice(i + 2, i + 6))) { out += c; continue; }
    if ('bfnrt'.includes(n) && !LATEX_WORDS.test(t.slice(i + 1))) { out += c; continue; }
    out += '\\\\'; // a lone LaTeX backslash: escape it
  }
  return out;
}

// Makes almost-JSON from language models parseable: LaTeX backslashes, raw line breaks, trailing commas, fences.
export function repairJSON(text) {
  let t = String(text).trim();
  const fenced = t.match(/```(?:json)?\s*([\s\S]*?)(?:```|$)/i);
  if (fenced && !t.startsWith('{')) t = fenced[1];
  const start = t.indexOf('{');
  if (start > 0) t = t.slice(start);
  t = fixBackslashes(t);
  return t.replace(/,\s*([}\]])/g, '$1');
}
// Closes brackets left open when a model stops mid-answer, keeping the complete part.
function closeTruncated(t) {
  const stack = [];
  let inStr = false, esc = false, lastSafe = -1;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') { stack.pop(); lastSafe = i; }
  }
  if (!stack.length) return t;
  let cut = t.slice(0, lastSafe + 1).replace(/,\s*$/, '');
  const st = [];
  inStr = false; esc = false;
  for (const c of cut) {
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === '{' || c === '[') st.push(c === '{' ? '}' : ']'); else if (c === '}' || c === ']') st.pop();
  }
  return cut + st.reverse().join('');
}

export function parseJSON(text) {
  const repaired = repairJSON(text);
  // The repaired text comes first: raw "\frac" can parse "successfully" into a form feed.
  for (const t of [repaired, closeTruncated(repaired), text]) {
    try { const v = JSON.parse(t); if (v && typeof v === 'object') return v; } catch {}
  }
  throw new Error('The AI model did not return valid JSON. Press “Make again”, or pick a stronger model in Settings.');
}

export async function chatJSON(system, user, opts = {}) {
  const messages = [
    { role: 'system', content: system + '\n\nReply with one JSON object only. No prose, no code fences. Inside JSON strings, write every LaTeX backslash twice (\\\\frac, \\\\alpha).' },
    { role: 'user', content: user },
  ];
  let out = await chat(messages, { ...opts, json: true });
  try { return parseJSON(out); } catch {}
  // Ask the model to fix its own reply once, then try a fresh answer.
  try {
    const fixed = await chat([...messages, { role: 'assistant', content: out.slice(0, 30000) },
      { role: 'user', content: 'That was not valid JSON. Send the same content again as one valid JSON object only, with LaTeX backslashes doubled.' }], { ...opts, json: true, temperature: 0 });
    return parseJSON(fixed);
  } catch {}
  out = await chat(messages, { ...opts, json: true, temperature: 0.2 });
  return parseJSON(out);
}

export async function chatStream(messages, onToken, { model, temperature = 0.5, signal } = {}) {
  const c = await aiConfig();
  const res = await send(c, { model: model || c.model, messages, temperature, stream: true });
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
