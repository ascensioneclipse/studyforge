import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../ctx.js';
import { configureSpeech, speak, stopSpeaking, voicePrefs, saveVoicePrefs, deviceVoices } from '../speech.js';
import { NATURAL_VOICES, naturalState, loadNatural, onNaturalProgress } from '../core/natural.js';
import ConnectButton from '../components/Connect.jsx';
import { listModels } from '../core/openrouter.js';
import { useDialog } from '../components/Dialog.jsx';
import { Capacitor } from '@capacitor/core';
import { ACCENTS, FONTS, SIZES, DEFAULT_THEME, loadTheme, saveTheme } from '../theme.js';
import { withReveal } from '../motion.jsx';

const LANGS = ['English', 'Hindi', 'Hinglish', 'Tamil', 'Bengali', 'Urdu', 'Marathi', 'Telugu', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi'];
const CLASSES = ['6', '7', '8', '9', '10', '11', '12', 'College'];
const PRESETS = [
  { name: 'Ollama (on this computer)', private: true, v: { llm_base_url: 'http://localhost:11434/v1', llm_model: 'llama3.1', vision_model: 'llama3.2-vision' } },
  { name: 'LM Studio (on this computer)', private: true, v: { llm_base_url: 'http://localhost:1234/v1', llm_model: '', vision_model: '' } },
  { name: 'OpenAI', v: { llm_base_url: 'https://api.openai.com/v1', llm_model: 'gpt-4o-mini', vision_model: 'gpt-4o-mini', tts_model: 'gpt-4o-mini-tts', stt_model: 'whisper-1' } },
  { name: 'OpenRouter', v: { llm_base_url: 'https://openrouter.ai/api/v1', llm_model: 'meta-llama/llama-3.3-70b-instruct', vision_model: 'google/gemini-2.0-flash-001' } },
  { name: 'Groq', v: { llm_base_url: 'https://api.groq.com/openai/v1', llm_model: 'llama-3.3-70b-versatile', vision_model: 'meta-llama/llama-4-scout-17b-16e-instruct', stt_model: 'whisper-large-v3' } },
  { name: 'Google Gemini', v: { llm_base_url: 'https://generativelanguage.googleapis.com/v1beta/openai', llm_model: 'gemini-2.0-flash', vision_model: 'gemini-2.0-flash' } },
];

function Profile() {
  const { user, setUser, config, notify } = useApp();
  const [f, setF] = useState({ name: user.name, ...user.prefs });
  const set = k => e => setF({ ...f, [k]: e.target.value });
  async function save(e) {
    e.preventDefault();
    const { name, ...prefs } = f;
    setUser((await api.put('/me', { name, prefs })).user);
    notify('Saved');
  }
  return (
    <form className="sheet stack" onSubmit={save}>
      <h2>About you</h2>
      <p className="muted" style={{ margin: 0 }}>Everything is pitched at your class and exam, in the language you pick.</p>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <label className="field" style={{ flex: 2, minWidth: 180 }}>Name<input className="input" value={f.name || ''} onChange={set('name')} /></label>
        <label className="field" style={{ flex: 1, minWidth: 110 }}>Class<select className="input" value={f.cls} onChange={set('cls')}>{CLASSES.map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="field" style={{ flex: 1, minWidth: 150 }}>Board or exam<select className="input" value={f.level} onChange={set('level')}>{config.levels.map(l => <option key={l}>{l}</option>)}</select></label>
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 700, marginBottom: 8 }}>Language for lessons <small className="faint">(science terms stay in English)</small></legend>
        <div className="lang-row">{LANGS.map(l => <button type="button" key={l} className="chip" aria-pressed={f.language === l} onClick={() => setF({ ...f, language: l })}>{l}</button>)}</div>
      </fieldset>
      <div><button className="btn primary">Save</button></div>
    </form>
  );
}

function AiModel() {
  const { setConfig, notify } = useApp();
  const [v, setV] = useState(null);
  const [test, setTest] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState([]);
  useEffect(() => { api.get('/ai').then(d => setV(d.values)); }, []);
  useEffect(() => {
    if (!v?.llm_base_url) return;
    const t = setTimeout(() => listModels(v.llm_base_url, v.llm_api_key).then(setModels).catch(() => setModels([])), 500);
    return () => clearTimeout(t);
  }, [v?.llm_base_url, v?.llm_api_key]);
  if (!v) return null;
  const set = k => e => setV({ ...v, [k]: e.target.value });
  const local = /\/\/(localhost|127\.0\.0\.1)/.test(v.llm_base_url);
  async function save(e) {
    e?.preventDefault();
    await api.put('/ai', v);
    const c = await api.get('/config');
    setConfig(c); configureSpeech(c);
    notify('Saved');
  }
  async function check() {
    setBusy(true); setTest(null);
    await api.put('/ai', v);
    try { const d = await api.post('/ai/test'); setTest({ ok: true, msg: `Connected. The model replied “${d.reply}”.` }); const c = await api.get('/config'); setConfig(c); configureSpeech(c); }
    catch (e) { setTest({ ok: false, msg: e.message }); }
    setBusy(false);
  }
  return (
    <form className="sheet stack" id="ai" onSubmit={save}>
      <h2>AI model</h2>
      <p className="muted" style={{ margin: 0 }}>StudyForge works with any OpenAI-compatible model. Your key is saved only in this browser and sent only to the provider you choose.</p>
      <div className="connect-card" style={{ margin: 0 }}>
        <div><b>Quickest: one click</b><p className="muted" style={{ margin: '4px 0 0' }}>Sign in with OpenRouter (Google sign-in works). A free model is picked for you. Free models have a daily limit; add credit on OpenRouter for more.</p></div>
        <ConnectButton>{/openrouter/.test(v.llm_base_url) && v.llm_api_key ? 'Reconnect OpenRouter' : 'Connect with OpenRouter'}</ConnectButton>
      </div>
      <p className="faint" style={{ margin: 0 }}>Or fill it in yourself. Free keys: <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google Gemini</a> · <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer">Groq</a>. Then choose the matching preset and paste the key.</p>
      <div className="lang-row">{PRESETS.map(p => <button type="button" key={p.name} className="chip" onClick={() => setV({ ...v, ...p.v })}>{p.name}</button>)}</div>
      <div className={local ? 'note' : 'note'} style={{ background: local ? 'var(--green-soft)' : 'var(--pen-soft)' }}>
        {local
          ? <>Fully private: your notes never leave this computer. Start Ollama so this page may talk to it: <code>OLLAMA_ORIGINS=* ollama serve</code>, then <code>ollama pull {v.llm_model || 'llama3.1'}</code>.</>
          : <>Your notes are sent to this provider to make your lessons. Nothing goes anywhere else. For complete privacy, run a model on this computer with Ollama.</>}
      </div>
      <label className="field">Address (base URL)<input className="input" value={v.llm_base_url} onChange={set('llm_base_url')} /></label>
      <label className="field">API key <small>Leave empty for Ollama and LM Studio.</small>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input className="input" type={showKey ? 'text' : 'password'} value={v.llm_api_key} onChange={set('llm_api_key')} autoComplete="off" />
          <button type="button" className="btn small" onClick={() => setShowKey(!showKey)}>{showKey ? 'Hide' : 'Show'}</button>
        </div>
      </label>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <label className="field" style={{ flex: 1, minWidth: 200 }}>Model {models.length > 0 && <small>{models.length} available; start typing to pick</small>}<input className="input" list="model-list" value={v.llm_model} onChange={set('llm_model')} /></label>
        <datalist id="model-list">{models.map(m => <option key={m.id} value={m.id}>{m.free ? 'free' : ''}</option>)}</datalist>
        <label className="field" style={{ flex: 1, minWidth: 200 }}>Model for photos <small>Reads notebook pages. Empty uses the main model.</small><input className="input" list="model-list" value={v.vision_model} onChange={set('vision_model')} /></label>
      </div>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Voices, recordings and advanced (optional)</summary>
        <div className="stack" style={{ marginTop: 12 }}>
          <p className="faint" style={{ margin: 0 }}>Without these, podcasts and read-aloud use your browser's own voices, and spoken answers use the browser's speech recognition. Add a speech-to-text model to turn class recordings into notes.</p>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <label className="field" style={{ flex: 1, minWidth: 180 }}>Voice model<input className="input" value={v.tts_model} onChange={set('tts_model')} placeholder="gpt-4o-mini-tts" /></label>
            <label className="field" style={{ flex: 1, minWidth: 120 }}>Teacher's voice<input className="input" value={v.tts_voice_a} onChange={set('tts_voice_a')} /></label>
            <label className="field" style={{ flex: 1, minWidth: 120 }}>Student's voice<input className="input" value={v.tts_voice_b} onChange={set('tts_voice_b')} /></label>
          </div>
          <label className="field">How much of your notes the model reads at once <small>In characters. Empty: 12,000 for models on this computer, 40,000 otherwise. Lower it if a small model returns broken results; for Ollama you can raise its memory with OLLAMA_CONTEXT_LENGTH=16384.</small>
            <input className="input" type="number" min="2000" step="1000" value={v.read_chars} onChange={set('read_chars')} placeholder="Automatic" /></label>
          <label className="field">Speech-to-text model<input className="input" value={v.stt_model} onChange={set('stt_model')} placeholder="whisper-1" /></label>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <label className="field" style={{ flex: 1, minWidth: 220 }}>Different address for voice <small>Only if voice comes from another provider.</small><input className="input" value={v.audio_base_url} onChange={set('audio_base_url')} /></label>
            <label className="field" style={{ flex: 1, minWidth: 220 }}>Its API key<input className="input" type="password" value={v.audio_api_key} onChange={set('audio_api_key')} autoComplete="off" /></label>
          </div>
        </div>
      </details>
      {test && <p className={test.ok ? 'note' : 'error'} style={test.ok ? { background: 'var(--green-soft)' } : undefined}>{test.msg}</p>}
      <div className="row">
        <button className="btn primary">Save</button>
        <button type="button" className="btn" onClick={check} disabled={busy}>{busy ? 'Checking…' : 'Save and test'}</button>
      </div>
    </form>
  );
}

function Voices() {
  const { user } = useApp();
  const [v, setV] = useState(voicePrefs);
  const [list, setList] = useState(deviceVoices);
  const [nat, setNat] = useState(naturalState);
  const [prog, setProg] = useState(null);
  const english = !user.prefs?.language || ['English', 'Hinglish'].includes(user.prefs.language);
  useEffect(() => {
    const refresh = () => setList(deviceVoices());
    window.speechSynthesis?.addEventListener?.('voiceschanged', refresh);
    const off = onNaturalProgress(p => {
      if (p.total) setProg(f => ({ ...f, [p.file]: [p.loaded, p.total] }));
      if (p.done || p.error) { setNat(naturalState()); setProg(null); }
    });
    return () => { window.speechSynthesis?.removeEventListener?.('voiceschanged', refresh); off(); stopSpeaking(); };
  }, []);
  const set = (k, val) => { const next = { ...v, [k]: val }; setV(next); saveVoicePrefs(next); if (k === 'engine' && val === 'natural') setNat({ ...naturalState(), loading: true }); };
  const download = () => { setNat({ ...naturalState(), loading: true }); loadNatural().catch(() => {}).finally(() => setNat(naturalState())); };
  const pct = prog && Object.values(prog).length ? Math.round(100 * Object.values(prog).reduce((a, [l]) => a + l, 0) / Object.values(prog).reduce((a, [, t]) => a + t, 0)) : null;
  const sample = 'Hi! I will read your lessons aloud. Newton\'s second law says force equals mass times acceleration.';
  const sorted = list.slice().sort((a, b) => (b.lang.startsWith('en-IN') - a.lang.startsWith('en-IN')) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
  const DeviceSelect = ({ k, label }) => (
    <label className="field" style={{ flex: 1, minWidth: 200 }}>{label}
      <select className="input" value={v[k]} onChange={e => set(k, e.target.value)}>
        <option value="">Best match (automatic)</option>
        {sorted.map(x => <option key={x.name} value={x.name}>{x.name} · {x.lang}</option>)}
      </select>
    </label>
  );
  const NaturalSelect = ({ k, label }) => (
    <label className="field" style={{ flex: 1, minWidth: 200 }}>{label}
      <select className="input" value={v[k]} onChange={e => set(k, e.target.value)}>{NATURAL_VOICES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
    </label>
  );
  return (
    <section className="sheet stack" id="voices">
      <h2>Voices</h2>
      <p className="muted" style={{ margin: 0 }}>Used for read-aloud, podcasts, video lessons and the viva.</p>
      <fieldset className="look-row">
        <legend>Voice</legend>
        <div className="lang-row">
          <button type="button" className="chip" aria-pressed={v.engine === 'device'} onClick={() => set('engine', 'device')}>This device's voices</button>
          <button type="button" className="chip" aria-pressed={v.engine === 'natural'} onClick={() => set('engine', 'natural')}>Natural voices (English)</button>
        </div>
      </fieldset>
      {v.engine === 'device' ? (
        <>
          <p className="faint" style={{ margin: 0 }}>Free and instant. Quality depends on your device: Chrome and Edge have good “Google” and “Natural” voices; on Android, install more voices in the phone's text-to-speech settings.</p>
          {list.length > 0 && <div className="row" style={{ alignItems: 'flex-start' }}><DeviceSelect k="deviceA" label="Main voice (teacher)" /><DeviceSelect k="deviceB" label="Second voice (podcast student)" /></div>}
        </>
      ) : (
        <>
          <p className="faint" style={{ margin: 0 }}>Very human-sounding voices made on this device by an open model (Kokoro). It downloads once (about 90 MB), then works offline and nothing you study leaves the device. English only: other languages keep using the device's voice.{!english && ' Your lesson language is not English, so you will mostly hear the device voice.'}</p>
          {nat.ready ? <p className="note" style={{ margin: 0 }}>Natural voices are ready.</p>
            : nat.failed ? <p className="error" style={{ margin: 0 }}>Could not load the voice model: {nat.failed} <button type="button" className="btn small" onClick={download}>Try again</button></p>
            : nat.loading ? <div className="stack" style={{ gap: 6 }}><div className="meter"><span style={{ width: `${pct ?? 5}%` }} /></div><span className="faint">Downloading the voice model{pct != null ? ` · ${pct}%` : '…'} You can keep studying; the device voice is used until it is ready.</span></div>
            : <div><button type="button" className="btn" onClick={download}>Download natural voices (90 MB)</button></div>}
          <div className="row" style={{ alignItems: 'flex-start' }}><NaturalSelect k="naturalA" label="Main voice (teacher)" /><NaturalSelect k="naturalB" label="Second voice (podcast student)" /></div>
        </>
      )}
      <label className="field">Speed · {v.rate.toFixed(2).replace(/0$/, '')}×
        <input type="range" min="0.7" max="1.6" step="0.05" value={v.rate} onChange={e => set('rate', Number(e.target.value))} />
      </label>
      <div className="row">
        <button type="button" className="btn" onClick={() => speak(sample)}>Hear the main voice</button>
        <button type="button" className="btn ghost" onClick={() => speak('And this is how I sound as the student in podcasts.', { voice: 'B' })}>Hear the second voice</button>
      </div>
    </section>
  );
}

const APK = 'https://github.com/ascensioneclipse/studyforge/releases/latest/download/StudyForge.apk';
function AndroidApp() {
  if (Capacitor.isNativePlatform()) return null;
  return (
    <section className="sheet stack">
      <h2>Android app</h2>
      <p className="muted" style={{ margin: 0 }}>The same StudyForge as an app for your phone, with the phone's own voice and microphone for the viva. Your data in the app is separate from this browser: move it with a backup.</p>
      <div className="row">
        <a className="btn primary" href={APK}>Download for Android</a>
        <a className="btn ghost" href="https://github.com/ascensioneclipse/studyforge/releases/latest">All versions</a>
      </div>
      <p className="faint" style={{ margin: 0 }}>Android asks you to allow installing apps from your browser the first time. The app is not on the Play Store.</p>
    </section>
  );
}

function YourData() {
  const { notify } = useApp();
  const dialog = useDialog();
  const [usage, setUsage] = useState('');
  const [persisted, setPersisted] = useState(null);
  const fileRef = useRef();
  useEffect(() => {
    navigator.storage?.estimate?.().then(e => setUsage(`${(e.usage / 1048576).toFixed(1)} MB used`));
    navigator.storage?.persisted?.().then(setPersisted);
  }, []);
  async function backup() {
    const dump = await api.get('/backup');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(dump)], { type: 'application/json' }));
    a.download = `studyforge-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }
  async function restore(file) {
    if (!(await dialog.confirm({ title: 'Restore this backup?', body: 'Everything in this browser is replaced with what is in the file.', confirm: 'Restore', danger: true }))) return;
    try { await api.post('/backup', JSON.parse(await file.text())); location.reload(); }
    catch (e) { dialog.alert({ title: 'Could not restore', body: e.message.includes('JSON') ? 'That file is not a StudyForge backup.' : e.message }); }
  }
  async function wipe() {
    if (!(await dialog.prompt({ title: 'Delete everything?', body: 'All your notes, plans, chats, papers and settings are removed from this browser. This cannot be undone.', typeToConfirm: 'DELETE', confirm: 'Delete everything', danger: true }))) return;
    await api.del('/everything');
    location.href = import.meta.env.BASE_URL;
  }
  return (
    <section className="sheet stack">
      <h2>Your data</h2>
      <p className="muted" style={{ margin: 0 }}>Everything you add or make is stored only in this browser on this device{usage ? ` (${usage})` : ''}. There are no accounts and no StudyForge servers. Clearing your browser's site data deletes it, so save a backup now and then.</p>
      {persisted === false && navigator.storage?.persist && (
        <p className="note" style={{ margin: 0 }}>Your browser may clear this data when space runs low. <button className="btn small" onClick={async () => { const ok = await navigator.storage.persist(); setPersisted(ok); notify(ok ? 'Storage kept safe' : 'The browser did not allow it'); }}>Keep my data safe</button></p>
      )}
      <div className="row">
        <button className="btn" onClick={backup}>Download a backup</button>
        <button className="btn" onClick={() => fileRef.current.click()}>Restore a backup</button>
        <input ref={fileRef} type="file" hidden accept="application/json,.json" onChange={e => e.target.files[0] && restore(e.target.files[0])} />
        <button className="btn danger" onClick={wipe}>Delete everything</button>
      </div>
      <p className="faint" style={{ margin: 0 }}>Backups include your AI key. Keep the file somewhere private.</p>
      <p className="faint" style={{ margin: 0 }}>StudyForge version {__BUILD__}</p>
    </section>
  );
}

function Look() {
  const [t, setT] = useState(loadTheme);
  const set = (k, v, e) => { const next = { ...t, [k]: v }; setT(next); withReveal(e, () => saveTheme(next)); };
  const Chips = ({ k, options, label }) => (
    <fieldset className="look-row">
      <legend>{label}</legend>
      <div className="lang-row">{options.map(([v, name]) => <button type="button" key={v} className="chip" aria-pressed={t[k] === v} onClick={e => set(k, v, e)}>{name}</button>)}</div>
    </fieldset>
  );
  return (
    <section className="sheet stack" id="look">
      <h2>Look and feel</h2>
      <p className="muted" style={{ margin: 0 }}>Changes show straight away and are kept in this browser.</p>
      <Chips k="mode" label="Theme" options={[['system', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']]} />
      <fieldset className="look-row">
        <legend>Colour</legend>
        <div className="swatches">
          {Object.entries(ACCENTS).map(([k, a]) => (
            <button type="button" key={k} className="swatch" aria-pressed={t.accent === k} onClick={e => set('accent', k, e)} title={a.name}>
              <i style={{ background: a.light[0] }} /><span>{a.name}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <Chips k="size" label="Text size" options={Object.keys(SIZES).map(k => [k, k[0].toUpperCase() + k.slice(1)])} />
      <Chips k="font" label="Reading font" options={Object.entries(FONTS).map(([k, f]) => [k, f.name])} />
      <Chips k="paper" label="Background" options={[['plain', 'Plain'], ['grid', 'Graph paper'], ['lined', 'Ruled'], ['dots', 'Dots']]} />
      <Chips k="motion" label="Animations" options={[['full', 'On'], ['calm', 'Off']]} />
      <fieldset className="look-row">
        <legend>Sidebar</legend>
        <div className="lang-row">
          <button type="button" className="chip" aria-pressed={t.focus} onClick={() => set('focus', !t.focus)}>Focus timer</button>
          <button type="button" className="chip" aria-pressed={t.quote} onClick={() => set('quote', !t.quote)}>Daily quote</button>
        </div>
      </fieldset>
      <div><button type="button" className="btn ghost" onClick={() => { setT(DEFAULT_THEME); saveTheme(DEFAULT_THEME); }}>Reset to default</button></div>
    </section>
  );
}

export default function Settings() {
  useEffect(() => { if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, []);
  return (
    <div style={{ maxWidth: 820 }}>
      <div className="page-head"><h1>Settings</h1></div>
      <Profile />
      <Look />
      <Voices />
      <AiModel />
      <AndroidApp />
      <YourData />
      <p className="faint" style={{ marginTop: 24 }}>StudyForge is free and open-source software (AGPL-3.0). Like any AI, it can make mistakes; your textbook and teacher stay the final word.</p>
    </div>
  );
}
