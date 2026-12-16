import { useRef, useState, useEffect } from 'react';
import { api } from '../api.js';
import { useApp } from '../ctx.js';
import Icon from './Icon.jsx';

const TABS = [['files', 'Photos & files'], ['chapter', 'NCERT chapter'], ['youtube', 'YouTube link'], ['record', 'Record a class'], ['text', 'Paste text']];

export function ChapterPicker({ onPick, busy }) {
  const { config, user } = useApp();
  const classes = Object.keys(config.syllabus);
  const [cls, setCls] = useState(classes.includes(user.prefs.cls) ? user.prefs.cls : '12');
  const subjects = Object.keys(config.syllabus[cls] || {});
  const [subject, setSubject] = useState(subjects[0]);
  const [custom, setCustom] = useState({ cls: user.prefs.cls || '', subject: '', chapter: '' });
  useEffect(() => { if (!subjects.includes(subject)) setSubject(subjects[0]); }, [cls]);
  const chapters = config.syllabus[cls]?.[subject] || [];
  return (
    <div className="stack">
      <div className="row">
        <label className="field" style={{ flex: 1 }}>Class
          <select className="input" value={cls} onChange={e => setCls(e.target.value)}>{classes.map(c => <option key={c}>{c}</option>)}</select>
        </label>
        <label className="field" style={{ flex: 2 }}>Subject
          <select className="input" value={subject} onChange={e => setSubject(e.target.value)}>{subjects.map(s => <option key={s}>{s}</option>)}</select>
        </label>
      </div>
      <ul className="list sheet" style={{ padding: '4px 16px', maxHeight: 300, overflow: 'auto' }}>
        {chapters.map((ch, i) => (
          <li key={ch}><button className="list-link" style={{ width: '100%', border: 0, background: 'none', cursor: 'pointer', textAlign: 'left' }} disabled={busy} onClick={() => onPick({ cls, subject, chapter: ch })}>
            <span className="faint" style={{ width: 22 }}>{i + 1}</span><span className="grow title">{ch}</span><Icon name="plus" />
          </button></li>
        ))}
      </ul>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Chapter not listed? Type it</summary>
        <div className="row" style={{ marginTop: 10 }}>
          <input className="input" style={{ width: 80 }} placeholder="Class" value={custom.cls} onChange={e => setCustom({ ...custom, cls: e.target.value })} />
          <input className="input" style={{ flex: 1, minWidth: 120 }} placeholder="Subject" value={custom.subject} onChange={e => setCustom({ ...custom, subject: e.target.value })} />
          <input className="input" style={{ flex: 2, minWidth: 180 }} placeholder="Chapter or topic" value={custom.chapter} onChange={e => setCustom({ ...custom, chapter: e.target.value })} />
          <button className="btn" disabled={busy || !custom.chapter} onClick={() => onPick(custom)}>Add</button>
        </div>
      </details>
    </div>
  );
}

function Recorder({ onDone }) {
  const [state, setState] = useState('idle');
  const [secs, setSecs] = useState(0);
  const rec = useRef();
  const timer = useRef();
  async function start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    const r = new MediaRecorder(stream);
    r.ondataavailable = e => chunks.push(e.data);
    r.onstop = () => { stream.getTracks().forEach(t => t.stop()); onDone(new File([new Blob(chunks, { type: r.mimeType })], `Class recording ${new Date().toLocaleString()}.webm`, { type: r.mimeType })); };
    r.start(1000);
    rec.current = r;
    setState('rec'); setSecs(0);
    timer.current = setInterval(() => setSecs(s => s + 1), 1000);
  }
  function stop() { clearInterval(timer.current); rec.current?.stop(); setState('idle'); }
  useEffect(() => () => clearInterval(timer.current), []);
  const mm = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  return (
    <div className="row" style={{ gap: 20 }}>
      <button className={`mic ${state === 'rec' ? 'live' : ''}`} onClick={state === 'rec' ? stop : start} aria-label={state === 'rec' ? 'Stop recording' : 'Start recording'}>
        <Icon name={state === 'rec' ? 'stop' : 'mic'} />
      </button>
      <div>
        <b style={{ fontSize: '1.6rem', fontFamily: 'var(--display)' }}>{mm}</b>
        <p className="muted" style={{ margin: 0 }}>{state === 'rec' ? 'Recording. Keep this tab open, then press stop.' : 'Record your teacher in class. It is turned into notes when you stop.'}</p>
      </div>
    </div>
  );
}

export default function AddSource({ onClose, onAdded }) {
  const { config } = useApp();
  const [tab, setTab] = useState('files');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const [url, setUrl] = useState('');
  const [text, setText] = useState({ title: '', text: '' });
  const fileRef = useRef();

  async function go(fn) {
    setBusy(true); setError('');
    try { const d = await fn(); onAdded(d.ids); }
    catch (e) { setError(e.message); }
    setBusy(false);
  }
  const sendFiles = files => go(() => { const fd = new FormData(); [...files].forEach(f => fd.append('files', f)); return api.post('/sources/upload', fd); });

  useEffect(() => {
    const esc = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);

  return (
    <div className="modal-back" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="add-title">
        <div className="modal-head">
          <h2 id="add-title" style={{ margin: 0 }}>Add notes</h2>
          <button className="btn ghost small" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="tabs" role="tablist">
          {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        {tab === 'files' && (
          <div className="stack">
            <div className={`drop ${over ? 'over' : ''}`} tabIndex={0} role="button"
              onClick={() => fileRef.current.click()} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && fileRef.current.click()}
              onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
              onDrop={e => { e.preventDefault(); setOver(false); sendFiles(e.dataTransfer.files); }}>
              <Icon name="camera" />
              <p style={{ margin: '8px 0 4px', fontWeight: 700 }}>Snap or drop your notebook pages, PDFs or recordings</p>
              <p className="faint" style={{ margin: 0 }}>Photos of one chapter become one set of notes. Clear, well-lit photos read best.</p>
            </div>
            <input ref={fileRef} type="file" hidden multiple accept="image/*,application/pdf,audio/*,video/*,.txt,.md" onChange={e => sendFiles(e.target.files)} />
          </div>
        )}
        {tab === 'chapter' && <ChapterPicker busy={busy} onPick={c => go(() => api.post('/sources/chapter', c))} />}
        {tab === 'youtube' && (
          <form className="stack" onSubmit={e => { e.preventDefault(); go(() => api.post('/sources/link', { url })); }}>
            <label className="field">YouTube link<input className="input" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" /></label>
            <p className="faint" style={{ margin: 0 }}>Works with videos that have captions.</p>
            <button className="btn primary" disabled={busy || !url}>Add video</button>
          </form>
        )}
        {tab === 'record' && (config.serverSTT
          ? <Recorder onDone={f => sendFiles([f])} />
          : <p className="note">Turning recordings into notes needs a speech-to-text model. Add one in Settings → AI model.</p>)}
        {tab === 'text' && (
          <form className="stack" onSubmit={e => { e.preventDefault(); go(() => api.post('/sources/text', text)); }}>
            <label className="field">Title<input className="input" value={text.title} onChange={e => setText({ ...text, title: e.target.value })} placeholder="Electrostatics class notes" /></label>
            <label className="field">Notes<textarea className="input" rows={8} value={text.text} onChange={e => setText({ ...text, text: e.target.value })} /></label>
            <button className="btn primary" disabled={busy || text.text.length < 20}>Add notes</button>
          </form>
        )}
        {busy && <p className="waiting" style={{ padding: '14px 0 0' }}><span className="spinner" /> Uploading…</p>}
        {error && <p className="error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
      </div>
    </div>
  );
}
