import { useState } from 'react';
import Md from '../components/Md.jsx';
import { Score } from '../motion.jsx';
import { confetti } from '../motion.jsx';

const L = 'ABCDEFGH';
export default function Quiz({ data, progress, save }) {
  const qs = data.questions;
  const [answers, setAnswers] = useState(progress.completed ? {} : progress.answers || {});
  const [i, setI] = useState(progress.completed ? qs.length : Math.min(progress.index || 0, qs.length));
  const [review, setReview] = useState(false);
  const q = qs[i];
  const picked = answers[i];

  function pick(o, e) {
    if (picked !== undefined) return;
    if (o === q.answer && e) confetti({ x: e.clientX / innerWidth, y: e.clientY / innerHeight, count: 26 });
    const next = { ...answers, [i]: o };
    setAnswers(next);
    save({ answers: next, index: i, fraction: Object.keys(next).length / qs.length });
  }
  function nextQ() {
    const n = i + 1;
    setI(n);
    if (n >= qs.length) {
      const score = qs.reduce((a, q, k) => a + (answers[k] === q.answer ? 1 : 0), 0);
      save({ answers, index: n, completed: true, fraction: 1, score, best: Math.max(score, progress.best || 0), attempts: (progress.attempts || 0) + 1 });
    } else save({ index: n });
  }
  function restart() { setAnswers({}); setI(0); setReview(false); save({ answers: {}, index: 0, completed: false, fraction: 0 }); }

  if (i >= qs.length) {
    const finalAnswers = Object.keys(answers).length ? answers : progress.answers || {};
    const score = qs.reduce((a, q, k) => a + (finalAnswers[k] === q.answer ? 1 : 0), 0);
    const pct = Math.round((score / qs.length) * 100);
    return (
      <div className="reader stack">
        <div className="sheet">
          <div className="row" style={{ gap: 18 }}>
            <Score value={score} max={qs.length} />
            <div><b>{pct >= 80 ? 'Strong. You know this.' : pct >= 50 ? 'Getting there. Review the ones you missed.' : 'Worth another go after a quick revision.'}</b>
              {progress.best != null && <div className="faint">Best: {progress.best}/{qs.length} · Attempts: {progress.attempts || 1}</div>}</div>
          </div>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={restart}>Try again</button>
            <button className="btn" onClick={() => setReview(!review)}>{review ? 'Hide answers' : 'See answers'}</button>
          </div>
        </div>
        {review && qs.map((q, k) => (
          <div key={k} className="sheet">
            <div className="q-count">Question {k + 1} · {finalAnswers[k] === q.answer ? <span style={{ color: 'var(--green)' }}>Right</span> : <span style={{ color: 'var(--red)' }}>Missed</span>}</div>
            <Md className="question">{q.q}</Md>
            <p><b>Answer:</b> <Md inline>{q.options[q.answer]}</Md>{finalAnswers[k] !== undefined && finalAnswers[k] !== q.answer && <> · You picked <Md inline>{q.options[finalAnswers[k]]}</Md></>}</p>
            <Md className="muted">{q.explanation}</Md>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="reader">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="q-count">Question {i + 1} of {qs.length}</span>
        <div className="meter" style={{ width: 160 }}><span style={{ width: `${(i / qs.length) * 100}%` }} /></div>
      </div>
      <div className="q-enter" key={i}>
      <Md className="question">{q.q}</Md>
      <div className="options" role="group" aria-label="Choices">
        {q.options.map((o, k) => {
          const cls = picked === undefined ? '' : k === q.answer ? 'right' : k === picked ? 'wrong' : '';
          return (
            <button key={k} className={`option ${cls}`} onClick={e => pick(k, e)} disabled={picked !== undefined}>
              <span className="letter">{L[k]}</span><Md inline>{o}</Md>
            </button>
          );
        })}
      </div>
      </div>
      {picked !== undefined && (
        <>
          <div className="explain" role="status">
            <b style={{ color: picked === q.answer ? 'var(--green)' : 'var(--red)' }}>{picked === q.answer ? 'Right.' : `Not quite. It's ${L[q.answer]}.`}</b>
            <Md>{q.explanation}</Md>
          </div>
          <button className="btn primary" style={{ marginTop: 16 }} onClick={nextQ} autoFocus>{i + 1 === qs.length ? 'See my score' : 'Next question'}</button>
        </>
      )}
    </div>
  );
}
