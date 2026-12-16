import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import Md from '../components/Md.jsx';
import { useDialog } from '../components/Dialog.jsx';
import { Score } from '../motion.jsx';

export default function PaperTool({ item, data, progress, setItem }) {
  const dialog = useDialog();
  const [answers, setAnswers] = useState(progress.answers || {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [started, setStarted] = useState(progress.started || null);
  const [now, setNow] = useState(Date.now());
  const result = progress.result;
  const saveTimer = useRef();
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  function setA(key, v) {
    const next = { ...answers, [key]: v };
    setAnswers(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => api.put(`/items/${item.id}/progress`, { progress: { answers: next, fraction: Object.values(next).filter(Boolean).length / total } }), 800);
  }
  async function start() {
    const t = Date.now();
    setStarted(t);
    await api.put(`/items/${item.id}/progress`, { progress: { started: t } });
  }
  async function submit() {
    const unanswered = total - Object.values(answers).filter(Boolean).length;
    if (!(await dialog.confirm({ title: 'Hand in the paper?', body: unanswered ? `${unanswered} question${unanswered > 1 ? 's are' : ' is'} still blank. You can't change answers after marking.` : "You can't change answers after marking.", confirm: 'Hand in' }))) return;
    setBusy(true); setError('');
    try {
      const d = await api.post(`/items/${item.id}/grade`, { answers });
      setItem(d.progress);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { setError(e.message); }
    setBusy(false);
  }
  async function retake() {
    const d = await api.put(`/items/${item.id}/progress`, { progress: { answers: {}, result: null, started: null, completed: false } });
    setAnswers({}); setStarted(null); setItem(d.progress);
  }

  let n = 0;
  const total = data.sections.reduce((a, s) => a + s.questions.length, 0);
  const maxMarks = data.sections.reduce((a, s) => a + s.questions.reduce((b, q) => b + (Number(q.marks) || 0), 0), 0);
  const left = started && data.duration_min ? Math.max(0, started + data.duration_min * 60000 - now) : null;
  const mm = left != null ? `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}` : '';

  return (
    <div className="paper stack">
      {result ? (
        <div className="sheet">
          <div className="row" style={{ gap: 18 }}>
            <Score value={result.total} max={result.max} />
            <div><b>{Math.round((result.total / result.max) * 100)}%</b><div className="faint">Marked against the marking scheme. Feedback is under each answer.</div></div>
          </div>
          <button className="btn" style={{ marginTop: 14 }} onClick={retake}>Write it again</button>
        </div>
      ) : !started ? (
        <div className="sheet">
          <h2>{data.title}</h2>
          <p className="muted">{maxMarks} marks{data.duration_min ? ` · ${data.duration_min} minutes` : ''} · {total} questions. Write your answers in the boxes. Your work saves as you type.</p>
          <button className="btn primary" onClick={start}>Start the paper</button>
        </div>
      ) : (
        <div className="player" style={{ background: 'var(--sheet)', color: 'var(--ink)', border: '1px solid var(--rule)' }}>
          <b>{left != null ? (left > 0 ? `${mm} left` : "Time's up. Finish your answer and hand in.") : 'No time limit'}</b>
          <span className="faint" style={{ marginLeft: 'auto' }}>{Object.values(answers).filter(Boolean).length} of {total} answered</span>
          <button className="btn primary small" onClick={submit} disabled={busy}>{busy ? <><span className="spinner" /> Marking…</> : 'Hand in'}</button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {(started || result) && data.sections.map((s, si) => (
        <section key={si} className="sheet">
          <h2>{s.name}</h2>
          {s.instructions && <p className="muted">{s.instructions}</p>}
          {s.questions.map((q, qi) => {
            const key = `${si}.${qi}`;
            const r = result?.results?.[key];
            n++;
            return (
              <div key={key} className="qrow">
                <div className="qhead"><span className="qnum">{n}.</span><Md>{q.q}</Md><span className="marks">[{q.marks}]</span></div>
                {q.type === 'mcq' && q.options?.length ? (
                  <div className="stack" style={{ gap: 6, margin: '10px 0 0 40px' }}>
                    {q.options.map((o, oi) => (
                      <label key={oi} className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                        <input type="radio" name={key} checked={answers[key] === o} onChange={() => setA(key, o)} disabled={!!result} />
                        <Md inline>{o}</Md>
                      </label>
                    ))}
                  </div>
                ) : (
                  <textarea className="input" style={{ marginTop: 10, minHeight: q.marks >= 5 ? 200 : q.marks >= 3 ? 130 : 80 }} value={answers[key] || ''} onChange={e => setA(key, e.target.value)} disabled={!!result} aria-label={`Answer to question ${n}`} />
                )}
                {r && (
                  <div className="verdict">
                    <span className="redpen">{r.awarded}/{q.marks}</span>{r.feedback}
                    <details style={{ marginTop: 6 }}><summary style={{ cursor: 'pointer' }}>Marking scheme</summary><Md>{q.scheme || q.answer || ''}</Md></details>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ))}
      {started && !result && <button className="btn primary" onClick={submit} disabled={busy}>{busy ? 'Marking…' : 'Hand in the paper'}</button>}
    </div>
  );
}
