import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, daysUntil, fmtDay, localToday } from '../api.js';
import { useApp, useLoad } from '../ctx.js';
import Icon from '../components/Icon.jsx';
import AddSource from '../components/AddSource.jsx';
import Loading from '../components/Loading.jsx';

function NewExam({ onCancel }) {
  const { user, config } = useApp();
  const nav = useNavigate();
  const sources = useLoad('/sources', { poll: d => d.sources.some(s => s.status === 'processing') });
  const [f, setF] = useState({ title: '', test_date: '', level: user.prefs.level || 'CBSE' });
  const [picked, setPicked] = useState([]);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const min = localToday();
  const toggle = id => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { const d = await api.post('/exams', { ...f, source_ids: picked }); nav(`/exams/${d.id}`); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  const usable = sources.data?.sources.filter(s => s.status !== 'error') || [];
  return (
    <form className="sheet stack" onSubmit={submit} style={{ maxWidth: 760 }}>
      <h2>Plan a test</h2>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <label className="field" style={{ flex: 2, minWidth: 220 }}>What's the test?<input className="input" required value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="Physics unit test 2" /></label>
        <label className="field" style={{ flex: 1, minWidth: 160 }}>Date<input className="input" type="date" required min={min} value={f.test_date} onChange={e => setF({ ...f, test_date: e.target.value })} /></label>
        <label className="field" style={{ flex: 1, minWidth: 150 }}>Exam level
          <select className="input" value={f.level} onChange={e => setF({ ...f, level: e.target.value })}>{config.levels.map(l => <option key={l}>{l}</option>)}</select>
        </label>
      </div>
      <div>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <b>What does it cover?</b>
          <button type="button" className="btn small" onClick={() => setAdding(true)}><Icon name="plus" />Add a chapter or notes</button>
        </div>
        {usable.length ? (
          <div className="row" style={{ gap: 8 }}>
            {usable.map(s => <button type="button" key={s.id} className="chip" aria-pressed={picked.includes(s.id)} onClick={() => toggle(s.id)}>{picked.includes(s.id) && <Icon name="check" />}{s.title}{s.status === 'processing' && ' (reading…)'}</button>)}
          </div>
        ) : <p className="muted">Add the NCERT chapters or your own notes for this test.</p>}
      </div>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="btn primary" disabled={busy || !picked.length}>{busy ? 'Planning…' : 'Make my plan'}</button>
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>}
      </div>
      {adding && <AddSource onClose={() => setAdding(false)} onAdded={ids => { setAdding(false); setPicked(p => [...p, ...ids]); sources.reload(); }} />}
    </form>
  );
}

export default function Exams() {
  const [params, setParams] = useSearchParams();
  const { data } = useLoad('/exams', { poll: d => d.exams.some(e => e.status === 'pending') });
  const showNew = params.get('new') === '1' || (data && !data.exams.length);
  if (!data) return <Loading />;
  const upcoming = data.exams.filter(e => daysUntil(e.test_date) >= 0);
  const past = data.exams.filter(e => daysUntil(e.test_date) < 0);
  return (
    <>
      <div className="page-head">
        <h1>Exam prep</h1>
        {!showNew && <button className="btn primary" onClick={() => setParams({ new: '1' })}><Icon name="plus" />Plan a test</button>}
      </div>
      <Link to="/boards" className="viva-cta">
        <span className="orb idle small"><Icon name="exam" /></span>
        <span><b>Board exams and timetable</b><small>Countdown to your boards, your date sheet, and a day-by-day timetable for as many days as you choose.</small></span>
      </Link>
      {showNew && <NewExam onCancel={data.exams.length ? () => setParams({}) : null} />}
      {upcoming.length > 0 && (
        <section className="section">
          <h2>Coming up</h2>
          <div className="cards">
            {upcoming.map(e => (
              <Link key={e.id} to={`/exams/${e.id}`} className="card-link">
                <div className="row" style={{ justifyContent: 'space-between' }}><b>{e.title}</b><span className="redpen">{daysUntil(e.test_date)}d</span></div>
                <span className="faint">{fmtDay(e.test_date, { weekday: 'long', day: 'numeric', month: 'long' })}{e.level ? ` · ${e.level}` : ''}</span>
                {e.status === 'pending' ? <span className="badge busy">Making the plan…</span> : e.status === 'error' ? <span className="badge err">Plan failed</span> : (
                  <><div className="meter"><span style={{ width: `${e.total ? (e.done / e.total) * 100 : 0}%` }} /></div><span className="faint">{e.done} of {e.total} steps done</span></>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}
      {past.length > 0 && (
        <section className="section"><h2>Past tests</h2>
          <ul className="list sheet" style={{ padding: '4px 18px' }}>{past.map(e => <li key={e.id}><Link className="list-link" to={`/exams/${e.id}`}><span className="grow title">{e.title}</span><span className="faint">{fmtDay(e.test_date)} · {e.done}/{e.total} done</span></Link></li>)}</ul>
        </section>
      )}
    </>
  );
}
