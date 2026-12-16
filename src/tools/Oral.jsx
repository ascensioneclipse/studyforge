import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../ctx.js';
import Icon from '../components/Icon.jsx';
import { speak, stopSpeaking, listen, canListen } from '../speech.js';
import { Score } from '../motion.jsx';

const LANG = { English: 'en-IN', Hindi: 'hi-IN', Hinglish: 'en-IN' };
export default function Oral({ item, data, progress, setItem }) {
  const { user } = useApp();
  const qs = data.questions;
  const answers = progress.answers || {};
  const [i, setI] = useState(Math.min(progress.index || 0, qs.length));
  const [text, setText] = useState('');
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const rec = useRef();
  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => { if (i < qs.length && !answers[i]) speak(qs[i].q); setText(''); }, [i]);

  async function toggleMic() {
    if (live) { setLive(false); const t = await rec.current.stop(); if (t) setText(t); return; }
    stopSpeaking();
    setLive(true);
    rec.current = listen(setText, LANG[user.prefs.language] || 'en-IN');
  }
  async function submit() {
    if (live) { setLive(false); await rec.current.stop(); }
    setBusy(true); setError('');
    try {
      const d = await api.post(`/items/${item.id}/oral`, { index: i, answer: text });
      setItem(d.progress);
      speak(d.progress.answers[i].feedback);
    } catch (e) { setError(e.message); }
    setBusy(false);
  }
  async function restart() {
    const d = await api.put(`/items/${item.id}/progress`, { progress: { answers: {}, index: 0, completed: false, fraction: 0 } });
    setItem(d.progress); setI(0);
  }

  if (i >= qs.length) {
    const total = Object.values(answers).reduce((a, r) => a + r.score, 0);
    return (
      <div className="reader stack">
        <div className="sheet">
          <div className="row" style={{ gap: 18 }}><Score value={total} max={qs.length * 5} /><b>Viva finished</b></div>
          <button className="btn" style={{ marginTop: 14 }} onClick={restart}>Take it again</button>
        </div>
        {qs.map((q, k) => answers[k] && (
          <div key={k} className="sheet">
            <div className="q-count">Question {k + 1} · {answers[k].score}/5</div>
            <p className="question" style={{ marginBottom: 8 }}>{q.q}</p>
            <p className="muted"><b>You said:</b> {answers[k].answer || '(nothing)'}</p>
            <p>{answers[k].feedback}</p>
          </div>
        ))}
      </div>
    );
  }
  const q = qs[i];
  const done = answers[i];
  return (
    <div className="reader stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="q-count">Question {i + 1} of {qs.length}</span>
        <div className="row">
          {item.source_id && <Link className="btn small" to={`/viva/${item.source_id}`}><Icon name="mic" />Hands-free viva</Link>}
          <button className="btn small" onClick={() => speak(q.q)}><Icon name="speaker" />Hear it again</button>
        </div>
      </div>
      <p className="question">{q.q}</p>
      {!done ? (
        <>
          <div className="row" style={{ gap: 20 }}>
            {canListen() && (
              <button className={`mic ${live ? 'live' : ''}`} onClick={toggleMic} aria-label={live ? 'Stop answering' : 'Answer out loud'}><Icon name={live ? 'stop' : 'mic'} /></button>
            )}
            <p className="muted" style={{ flex: 1, margin: 0 }}>{live ? 'Listening. Speak your answer, then press stop.' : canListen() ? 'Press the mic and answer out loud, like in a viva. You can also type.' : 'Type your answer. (This browser cannot listen; Chrome and Edge can.)'}</p>
          </div>
          <textarea className="input" value={text} onChange={e => setText(e.target.value)} placeholder="Your answer appears here" aria-label="Your answer" />
          <div className="row">
            <button className="btn primary" onClick={submit} disabled={busy || !text.trim()}>{busy ? <><span className="spinner" /> Checking…</> : 'Check my answer'}</button>
            <button className="btn ghost" onClick={() => setI(i + 1)}>Skip</button>
          </div>
        </>
      ) : (
        <div className="explain">
          <b className="redpen" style={{ fontSize: '1.3rem' }}>{done.score}/5</b>
          <p style={{ marginTop: 6 }}>{done.feedback}</p>
          {q.points?.length > 0 && <><b>A full answer covers:</b><ul>{q.points.map((p, k) => <li key={k} style={{ color: done.covered?.includes(p) ? 'var(--green)' : undefined }}>{p}</li>)}</ul></>}
          <button className="btn primary" onClick={() => { stopSpeaking(); setI(i + 1); }} autoFocus>{i + 1 === qs.length ? 'See my result' : 'Next question'}</button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
