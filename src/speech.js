// Speech out: your AI provider's voice model if you set one in Settings, otherwise the browser's own voices.
// Speech in: the browser's speech recognition where it exists, otherwise a recording sent to your speech-to-text model.
import { tts, stt } from './core/llm.js';
let serverTTS = false;
let serverSTT = false;
export function configureSpeech(cfg) { serverTTS = !!cfg.serverTTS; serverSTT = !!cfg.serverSTT; }

let current = null;
export function stopSpeaking() {
  if (current) { current.cancelled = true; current.audio?.pause(); current = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

function browserVoice(which) {
  const voices = speechSynthesis.getVoices();
  const en = voices.filter(v => /en[-_](IN|GB|US)/i.test(v.lang));
  const pool = en.length ? en : voices;
  if (!pool.length) return null;
  const female = pool.filter(v => /female|zira|samantha|veena|heera|google uk english female|aria|jenny/i.test(v.name));
  const male = pool.filter(v => /male|david|daniel|rishi|ravi|google uk english male|guy/i.test(v.name) && !/female/i.test(v.name));
  return which === 'B' ? (male[0] || pool[1] || pool[0]) : (female[0] || pool[0]);
}

// Speaks text and resolves when it finishes (or is stopped).
export function speak(text, { voice = 'A', rate = 1 } = {}) {
  const job = { cancelled: false };
  current = job;
  const clean = text.replace(/\$\$?([^$]+)\$\$?/g, '$1').replace(/[*#_`>]/g, '');
  if (serverTTS) {
    return tts(clean, voice)
      .then(blob => new Promise(resolve => {
        if (job.cancelled) return resolve();
        const audio = new Audio(URL.createObjectURL(blob));
        audio.playbackRate = rate;
        job.audio = audio;
        audio.onended = audio.onerror = () => resolve();
        audio.play().catch(() => resolve());
      }))
      .catch(() => (job.cancelled ? undefined : browserSpeak(clean, voice, rate, job)));
  }
  return browserSpeak(clean, voice, rate, job);
}
function browserSpeak(text, voice, rate, job) {
  if (!('speechSynthesis' in window)) return Promise.resolve();
  return new Promise(resolve => {
    // Long text is split into sentences: some browsers stop speaking after ~15 seconds.
    const parts = text.match(/[^.!?।]+[.!?।]*\s*/g) || [text];
    let i = 0;
    const next = () => {
      if (job.cancelled || i >= parts.length) return resolve();
      const u = new SpeechSynthesisUtterance(parts[i++]);
      const v = browserVoice(voice);
      if (v) u.voice = v;
      u.rate = rate;
      u.pitch = voice === 'B' ? 0.9 : 1.05;
      u.onend = next;
      u.onerror = () => resolve();
      speechSynthesis.speak(u);
    };
    next();
  });
}

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = () => !!Recognition || (serverSTT && !!navigator.mediaDevices && 'MediaRecorder' in window);

// Starts listening. onText gets the running transcript; returns a stop() that resolves to the final text.
export function listen(onText, lang = 'en-IN') {
  if (Recognition && !serverSTT) {
    const r = new Recognition();
    r.lang = lang; r.interimResults = true; r.continuous = true;
    let finalText = '';
    let resolveStop;
    const done = new Promise(res => { resolveStop = res; });
    r.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript + ' ';
        else interim += e.results[i][0].transcript;
      }
      onText((finalText + interim).trim());
    };
    r.onend = () => resolveStop(finalText.trim());
    r.onerror = () => resolveStop(finalText.trim());
    r.start();
    return { stop: () => { r.stop(); return done; } };
  }
  let rec, chunks = [], stream;
  const ready = navigator.mediaDevices.getUserMedia({ audio: true }).then(s => {
    stream = s;
    rec = new MediaRecorder(s);
    rec.ondataavailable = e => chunks.push(e.data);
    rec.start();
    onText('Recording… press stop when you finish.');
  });
  return {
    stop: () => ready.then(() => new Promise(resolve => {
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
