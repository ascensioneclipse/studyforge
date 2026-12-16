// Speech out: your AI provider's voice model if you set one in Settings, otherwise the browser's own voices.
// Speech in: the browser's speech recognition where it exists, otherwise a recording sent to your speech-to-text model.
import { tts, stt } from './core/llm.js';
import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { SpeechRecognition as NativeRec } from '@capacitor-community/speech-recognition';

import { naturalAudio, naturalState, loadNatural } from './core/natural.js';

// The student's voice choices, kept in this browser.
export const DEFAULT_VOICE = { engine: 'device', deviceA: '', deviceB: '', naturalA: 'af_heart', naturalB: 'am_michael', rate: 1 };
export function voicePrefs() { try { return { ...DEFAULT_VOICE, ...JSON.parse(localStorage.getItem('sf_voice') || '{}') }; } catch { return { ...DEFAULT_VOICE }; } }
export function saveVoicePrefs(v) { localStorage.setItem('sf_voice', JSON.stringify(v)); if (v.engine === 'natural') loadNatural().catch(() => {}); }
const useNatural = () => voicePrefs().engine === 'natural' && lang.startsWith('en');

// In the Android app the WebView has no speech APIs, so the phone's own voice and recogniser are used.
const native = Capacitor.isNativePlatform();

let serverTTS = false;
let serverSTT = false;
let lang = 'en-IN';
const LANG = { Hindi: 'hi-IN', Tamil: 'ta-IN', Bengali: 'bn-IN', Urdu: 'ur-IN', Marathi: 'mr-IN', Telugu: 'te-IN', Gujarati: 'gu-IN', Kannada: 'kn-IN', Malayalam: 'ml-IN', Punjabi: 'pa-IN' };
export function configureSpeech(cfg, prefs) {
  serverTTS = !!cfg.serverTTS; serverSTT = !!cfg.serverSTT;
  if (prefs) lang = LANG[prefs.language] || 'en-IN';
  // Warm up the natural voice in the background so it is ready when needed.
  if (useNatural() && !serverTTS) loadNatural().catch(() => {});
}
export const deviceVoices = () => { loadVoices(); return voices.slice(); };

// Turns LaTeX and symbols into words a voice can say.
const GREEK = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau phi chi psi omega'.split(' ');
export function speakable(text) {
  let s = String(text);
  const math = t => t
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, ' $1 over $2 ')
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, ' root of $1 ')
    .replace(/\^\s*\{?2\}?/g, ' squared ').replace(/\^\s*\{?3\}?/g, ' cubed ').replace(/\^\s*\{([^{}]*)\}/g, ' to the power $1 ').replace(/\^\s*(\w)/g, ' to the power $1 ')
    .replace(/_\s*\{?0\}?/g, ' nought ').replace(/_\s*\{([^{}]*)\}/g, ' $1 ').replace(/_\s*(\w)/g, ' $1 ')
    .replace(new RegExp(`\\\\(${GREEK.join('|')})`, 'gi'), ' $1 ')
    .replace(/\\times|\\cdot/g, ' times ').replace(/\\propto/g, ' is proportional to ').replace(/\\approx/g, ' is about ')
    .replace(/\\(neq|ne)\b/g, ' is not equal to ').replace(/\\(leq|le)\b/g, ' is at most ').replace(/\\(geq|ge)\b/g, ' is at least ')
    .replace(/\\(rightarrow|to)\b/g, ' gives ').replace(/\\infty/g, ' infinity ').replace(/\\Delta/g, ' delta ').replace(/\\vec\s*\{?(\w)\}?/g, ' vector $1 ')
    .replace(/\\(sin|cos|tan|log|ln)\b/g, ' $1 ').replace(/\\(int)\b/g, ' integral of ').replace(/\\sum/g, ' sum of ').replace(/\\degree|\^\\circ/g, ' degrees ')
    .replace(/\\[a-zA-Z]+/g, ' ').replace(/[{}]/g, ' ')
    .replace(/=/g, ' equals ').replace(/\+/g, ' plus ').replace(/(\s)-(\s)/g, ' minus ').replace(/\//g, ' over ');
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => math(t)).replace(/\$([^$]+)\$/g, (_, t) => math(t));
  return s.replace(/```[\s\S]*?```/g, ' ').replace(/[*#_`>|~]/g, ' ').replace(/\[(.*?)\]\(.*?\)/g, '$1').replace(/\s+/g, ' ').trim();
}

// Splits at sentence ends but not inside numbers like 3.14 or abbreviations like e.g.
function sentences(text) {
  const out = text.split(/(?<=[.!?।])\s+(?=[A-Z0-9"'(\u0900-\u0DFF])/);
  // merge tiny fragments so the voice keeps a natural rhythm
  const merged = [];
  for (const p of out.map(x => x.trim()).filter(Boolean)) {
    if (merged.length && (merged[merged.length - 1].length < 25 || p.length < 6)) merged[merged.length - 1] += ' ' + p;
    else merged.push(p);
  }
  return merged.length ? merged : [text];
}

let voices = [];
function loadVoices() { if ('speechSynthesis' in window) voices = speechSynthesis.getVoices(); }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.addEventListener?.('voiceschanged', loadVoices); }
const QUALITY = /natural|neural|online|google|premium|enhanced|siri/i;
function pickVoice(which) {
  if (!voices.length) loadVoices();
  const chosen = voicePrefs()[which === 'B' ? 'deviceB' : 'deviceA'];
  if (chosen) { const v = voices.find(x => x.name === chosen); if (v) return v; }
  const base = lang.split('-')[0];
  const exact = voices.filter(v => v.lang.replace('_', '-') === lang);
  const sameLang = voices.filter(v => v.lang.startsWith(base));
  const english = voices.filter(v => /^en[-_](IN|GB|US|AU)/i.test(v.lang));
  const pool = (exact.length ? exact : sameLang.length ? sameLang : english.length ? english : voices)
    .slice().sort((a, b) => QUALITY.test(b.name) - QUALITY.test(a.name));
  if (!pool.length) return null;
  const female = /female|zira|samantha|veena|heera|swara|neerja|aria|jenny|sonia|libby|kalpana|google .*english/i;
  const male = /\bmale|david|daniel|rishi|ravi|prabhat|madhur|guy|ryan|hemant/i;
  if (which === 'B') return pool.find(v => male.test(v.name) && !/female/i.test(v.name)) || pool[1] || pool[0];
  return pool.find(v => female.test(v.name)) || pool[0];
}

let current = null;
export function stopSpeaking() {
  if (current) { current.cancelled = true; current.audio?.pause(); current.finish?.(); current = null; }
  if (native) TextToSpeech.stop().catch(() => {});
  else if ('speechSynthesis' in window) speechSynthesis.cancel();
}

/**
 * Speaks text; resolves when it ends or is stopped.
 * onProgress(fraction 0..1) reports how far through the text the voice is, for syncing visuals.
 */
export async function speak(text, { voice = 'A', rate = 1, onProgress } = {}) {
  stopSpeaking();
  rate *= voicePrefs().rate || 1;
  const job = { cancelled: false };
  current = job;
  const clean = speakable(text);
  if (!clean) return;
  if (serverTTS) {
    try {
      const blob = await tts(clean, voice);
      if (job.cancelled) return;
      return await new Promise(resolve => {
        const audio = new Audio(URL.createObjectURL(blob));
        audio.playbackRate = rate;
        job.audio = audio;
        job.finish = resolve;
        audio.ontimeupdate = () => audio.duration && onProgress?.(audio.currentTime / audio.duration);
        audio.onended = audio.onerror = () => { URL.revokeObjectURL(audio.src); resolve(); };
        audio.play().catch(() => resolve());
      });
    } catch {
      if (job.cancelled) return;
      // Provider voice failed: fall back to the browser voice for this line.
    }
  }
  if (useNatural() && naturalState().ready) {
    try { return await naturalSpeak(clean, voice, rate, job, onProgress); }
    catch { if (job.cancelled) return; /* fall back to the device voice */ }
  }
  if (native) return nativeSpeak(clean, voice, rate, job, onProgress);
  return browserSpeak(clean, voice, rate, job, onProgress);
}

async function nativeSpeak(text, voice, rate, job, onProgress) {
  const parts = sentences(text);
  const total = parts.reduce((a, p) => a + p.length, 0);
  let said = 0;
  for (const part of parts) {
    if (job.cancelled) return;
    onProgress?.(said / total);
    try { await TextToSpeech.speak({ text: part, lang, rate, pitch: voice === 'B' ? 0.9 : 1.05, queueStrategy: 0 }); } catch { return; }
    said += part.length;
  }
  onProgress?.(1);
}

// Warms the cache for a line that is about to be spoken, so there is no gap before it.
export function prefetch(text, voice = 'A') {
  if (serverTTS) tts(speakable(text), voice).catch(() => {});
  else if (useNatural() && naturalState().ready) {
    const first = sentences(speakable(text))[0];
    const p = voicePrefs();
    if (first) naturalAudio(first, voice === 'B' ? p.naturalB : p.naturalA).catch(() => {});
  }
}

// Plays the natural voice sentence by sentence, making the next one while the current one plays.
async function naturalSpeak(text, voice, rate, job, onProgress) {
  const p = voicePrefs();
  const id = voice === 'B' ? p.naturalB : p.naturalA;
  const parts = sentences(text);
  const total = parts.reduce((a, x) => a + x.length, 0);
  let said = 0;
  for (let i = 0; i < parts.length; i++) {
    if (job.cancelled) return;
    const blob = await naturalAudio(parts[i], id);
    if (parts[i + 1]) naturalAudio(parts[i + 1], id).catch(() => {});
    if (job.cancelled) return;
    const start = said / total, span = parts[i].length / total;
    await new Promise(resolve => {
      const audio = new Audio(URL.createObjectURL(blob));
      audio.playbackRate = rate;
      job.audio = audio; job.finish = resolve;
      audio.ontimeupdate = () => audio.duration && onProgress?.(start + span * (audio.currentTime / audio.duration));
      audio.onended = audio.onerror = () => { URL.revokeObjectURL(audio.src); resolve(); };
      audio.play().catch(() => resolve());
    });
    said += parts[i].length;
  }
  onProgress?.(1);
}

function browserSpeak(text, voice, rate, job, onProgress) {
  if (!('speechSynthesis' in window)) return Promise.resolve();
  const parts = sentences(text);
  const total = parts.reduce((a, p) => a + p.length, 0);
  return new Promise(resolve => {
    let i = 0, said = 0;
    job.finish = resolve;
    const next = () => {
      if (job.cancelled || i >= parts.length) { onProgress?.(1); return resolve(); }
      const part = parts[i++];
      onProgress?.(said / total);
      said += part.length;
      const u = new SpeechSynthesisUtterance(part);
      const v = pickVoice(voice);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = lang;
      u.rate = rate;
      u.pitch = voice === 'B' ? 0.92 : 1.04;
      // Some browsers never fire 'end'; don't let playback hang if that happens.
      const guard = setTimeout(() => { u.onend = u.onerror = null; next(); }, (part.split(/\s+/).length / (2.6 * rate)) * 1000 + 4000);
      u.onend = () => { clearTimeout(guard); next(); };
      u.onerror = e => { clearTimeout(guard); if (e.error === 'interrupted' || e.error === 'canceled') resolve(); else next(); };
      speechSynthesis.speak(u);
      // Chrome pauses long speech after ~15s unless nudged.
      if (speechSynthesis.paused) speechSynthesis.resume();
    };
    // Chrome drops speech queued in the same tick as cancel().
    setTimeout(next, 60);
  });
}

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
export const liveListening = () => (native || !!Recognition) && !serverSTT;
export const canListen = () => native || !!Recognition || (serverSTT && !!navigator.mediaDevices && 'MediaRecorder' in window);

// Starts listening. onText gets the running transcript; returns a stop() that resolves to the final text.
export function listen(onText, language = lang) {
  if (native && !serverSTT) return nativeListen(onText, language);
  if (Recognition && !serverSTT) {
    const r = new Recognition();
    r.lang = language; r.interimResults = true; r.continuous = true;
    let finalText = '';
    let resolveStop;
    let stopping = false;
    const done = new Promise(res => { resolveStop = res; });
    r.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript + ' ';
        else interim += e.results[i][0].transcript;
      }
      onText((finalText + interim).trim());
    };
    // Chrome ends recognition after a pause; keep listening until the student presses stop.
    r.onend = () => { if (stopping) resolveStop(finalText.trim()); else { try { r.start(); } catch { resolveStop(finalText.trim()); } } };
    r.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { stopping = true; onText('Microphone blocked. Allow it in the address bar, or type instead.'); } };
    r.start();
    return { stop: () => { stopping = true; r.stop(); return done; } };
  }
  let rec, chunks = [], stream;
  const ready = navigator.mediaDevices.getUserMedia({ audio: true }).then(s => {
    stream = s;
    rec = new MediaRecorder(s);
    rec.ondataavailable = e => chunks.push(e.data);
    rec.start();
    onText('Recording… press stop when you finish.');
  }).catch(() => onText('Microphone blocked. Allow it in the address bar, or type instead.'));
  return {
    stop: () => ready.then(() => new Promise(resolve => {
      if (!rec) return resolve('');
      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        onText('Turning your answer into text…');
        try {
          const text = await stt(new Blob(chunks, { type: rec.mimeType }), 'speech.webm');
          onText(text);
          resolve(text);
        } catch { onText(''); resolve(''); }
      };
      rec.stop();
    })),
  };
}

// Android's recogniser stops after each pause; keep restarting it and add up the pieces until stop().
function nativeListen(onText, language) {
  let finalText = '', partial = '', stopping = false, handles = [];
  const flush = () => { if (partial) { finalText = `${finalText} ${partial}`.trim(); partial = ''; } };
  const begin = () => NativeRec.start({ language, partialResults: true, popup: false, maxResults: 1 }).catch(() => {});
  const ready = (async () => {
    try {
      const p = await NativeRec.requestPermissions();
      if (p.speechRecognition !== 'granted') { stopping = true; onText('Microphone blocked. Allow it in the phone settings for StudyForge, or type instead.'); return; }
    } catch {}
    handles.push(await NativeRec.addListener('partialResults', d => {
      partial = d.matches?.[0] || '';
      onText(`${finalText} ${partial}`.trim());
    }));
    handles.push(await NativeRec.addListener('listeningState', d => {
      if (d.status !== 'stopped') return;
      flush();
      if (!stopping) setTimeout(() => !stopping && begin(), 150);
    }));
    begin();
  })();
  return {
    stop: async () => {
      stopping = true;
      await ready;
      await NativeRec.stop().catch(() => {});
      flush();
      for (const h of handles) h.remove?.();
      return finalText.trim();
    },
  };
}
