// Board exams: a countdown, the date sheet, and a day-by-day timetable the student shapes themselves.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, fmtDay, localToday } from '../api.js';
import { useApp, useLoad } from '../ctx.js';
import Icon from '../components/Icon.jsx';
import Loading from '../components/Loading.jsx';
import { useDialog } from '../components/Dialog.jsx';
import { buildTimetable, KIND, daysBetween } from '../core/timetable.js';
import { useCountUp, confetti } from '../motion.jsx';

export function Countdown({ board, compact = false }) {
  const n = useCountUp(Math.max(0, board.days), 1100);
  const label = board.days > 0 ? `day${board.days === 1 ? '' : 's'} to your ${board.cls ? `Class ${board.cls} ` : ''}boards` : board.days === 0 ? 'Boards start today. You’ve got this.' : 'Boards have started';
  const weeks = Math.floor(board.days / 7);
  return (
    <div className={`countdown ${compact ? 'compact' : ''}`}>
      <div className="countdown-digits" aria-label={`${board.days} days`}>
        {String(n).padStart(board.days >= 100 ? 3 : 2, '0').split('').map((d, i) => <span key={i} className="digit"><b key={d}>{d}</b></span>)}
      </div>
      <div className="countdown-text">
        <b>{label}</b>
        <span className="muted">
          {board.days > 0 && `${weeks ? `${weeks} week${weeks === 1 ? '' : 's'}${board.days % 7 ? ` and ${board.days % 7} day${board.days % 7 === 1 ? '' : 's'}` : ''} · ` : ''}`}
          {board.next ? `${board.next.subject || 'First paper'} on ${fmtDay(board.next.date, { day: 'numeric', month: 'long' })}` : fmtDay(board.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          {board.estimated && ' (estimated)'}
        </span>
      </div>
    </div>
  );
}

function DateSheet({ board, onSaved }) {
  const [papers, setPapers] = useState(board.papers.length ? board.papers : [{ subject: '', date: '' }]);
  const [date, setDate] = useState(board.estimated ? '' : board.date);
  const [busy, setBusy] = useState(false);
  const set = (i, k, v) => setPapers(papers.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  async function save() {
    setBusy(true);
    await onSaved(await api.put('/boards', { date, papers }));
    setBusy(false);
  }
  return (
    <section className="sheet stack">
      <h2>Your date sheet</h2>
      <p className="muted" style={{ margin: 0 }}>{board.estimated ? 'The countdown uses the usual start of the board season. Add your real dates when the date sheet is out.' : 'The countdown goes to your first paper.'}</p>
      <label className="field" style={{ maxWidth: 260 }}>Boards start on<input className="input" type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      <div className="stack" style={{ gap: 8 }}>
        <b>Papers</b>
        {papers.map((p, i) => (
          <div key={i} className="row paper-row">
            <input className="input" style={{ flex: 2, minWidth: 160 }} placeholder="Subject" aria-label={`Paper ${i + 1} subject`} value={p.subject} onChange={e => set(i, 'subject', e.target.value)} />
            <input className="input" style={{ flex: 1, minWidth: 150 }} type="date" aria-label={`Paper ${i + 1} date`} value={p.date} onChange={e => set(i, 'date', e.target.value)} />
            {p.date && <span className="faint">{Math.max(0, daysBetween(localToday(), p.date))} days</span>}
            <button type="button" className="icon-btn" aria-label="Remove this paper" onClick={() => setPapers(papers.filter((_, j) => j !== i))}><Icon name="x" /></button>
          </div>
        ))}
        <div><button type="button" className="btn small" onClick={() => setPapers([...papers, { subject: '', date: '' }])}><Icon name="plus" />Add a paper</button></div>
      </div>
      <div><button className="btn primary" onClick={save} disabled={busy}>Save dates</button></div>
    </section>
  );
}

const DAY_CHOICES = [7, 14, 30, 60];
function Maker({ data, onMade, onCancel }) {
  const { config } = useApp();
  const untilBoards = data.board?.days > 0 ? data.board.days : null;
  const last = data.timetable?.opts;
  const [f, setF] = useState({
    days: last?.days || (untilBoards && untilBoards <= 120 ? untilBoards : 30),
    start: localToday(), weekdayHours: last?.weekdayHours ?? 3, weekendHours: last?.weekendHours ?? 5,
    startTime: last?.startTime || '17:00', slotMin: last?.slotMin || 45, breakMin: last?.breakMin ?? 10, restDay: last?.restDay ?? -1,
  });
  const [subjects, setSubjects] = useState(() => {
    const prev = new Map((data.timetable?.subjects || []).map(s => [s.name, s]));
    return data.subjects.map(name => ({ name, on: prev.size ? prev.has(name) : true, weak: prev.get(name)?.weak || false, custom: false }))
      .concat([...prev.values()].filter(s => !data.subjects.includes(s.name)).map(s => ({ ...s, on: true, custom: true })));
  });
  const [extra, setExtra] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF({ ...f, [k]: v });
  const chosen = subjects.filter(s => s.on);
  const syl = config.syllabus[data.cls] || {};
  const preview = useMemo(() => buildTimetable({ ...f, subjects: chosen.map(s => ({ name: s.name, weak: s.weak, chapters: syl[s.name] || [] })) }), [f, subjects, syl]);
  const count = k => preview.filter(x => x.kind === k).length;
  const chapters = chosen.reduce((a, s) => a + (syl[s.name]?.length || 1), 0);

  async function make() {
    setBusy(true); setError('');
    try { const d = await api.post('/timetable', { ...f, subjects: chosen.map(s => ({ name: s.name, weak: s.weak })) }); onMade(d.timetable); confetti({ count: 80 }); }
    catch (e) { setError(e.message); }
    setBusy(false);
  }
  const hours = (k, label) => (
    <label className="field" style={{ flex: 1, minWidth: 200 }}>{label} · <b>{f[k]} h</b>
      <input type="range" min="0" max="10" step="0.5" value={f[k]} onChange={e => set(k, Number(e.target.value))} />
    </label>
  );
  return (
    <section className="sheet stack maker">
      <h2>Make a timetable</h2>
      <fieldset className="look-row">
        <legend>How many days should it cover?</legend>
        <div className="lang-row">
          {DAY_CHOICES.map(d => <button key={d} type="button" className="chip" aria-pressed={f.days === d} onClick={() => set('days', d)}>{d} days</button>)}
          {untilBoards && !DAY_CHOICES.includes(untilBoards) && <button type="button" className="chip" aria-pressed={f.days === untilBoards} onClick={() => set('days', untilBoards)}>Until boards ({untilBoards} days)</button>}
          <label className="chip custom-days">Other: <input type="number" min="1" max="365" value={f.days} aria-label="Number of days" onChange={e => set('days', Math.max(1, Math.min(365, Number(e.target.value) || 1)))} /> days</label>
        </div>
        <p className="faint" style={{ margin: '6px 0 0' }}>From {fmtDay(f.start, { weekday: 'short', day: 'numeric', month: 'short' })} to {fmtDay(preview.length ? preview[preview.length - 1].day : f.start, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
      </fieldset>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <label className="field" style={{ minWidth: 160 }}>Start on
          <select className="input" value={f.start} onChange={e => set('start', e.target.value)}>
            <option value={localToday()}>Today</option>
            <option value={new Date(Date.now() + 864e5).toLocaleDateString('en-CA')}>Tomorrow</option>
          </select>
        </label>
        <label className="field" style={{ minWidth: 140 }}>Start studying at<input className="input" type="time" value={f.startTime} onChange={e => set('startTime', e.target.value)} /></label>
        <label className="field" style={{ minWidth: 150 }}>Day off
          <select className="input" value={f.restDay} onChange={e => set('restDay', Number(e.target.value))}>
            <option value={-1}>No day off</option><option value={0}>Sunday</option><option value={6}>Saturday</option>
          </select>
        </label>
      </div>
      <div className="row" style={{ alignItems: 'flex-start' }}>{hours('weekdayHours', 'School days')}{hours('weekendHours', 'Weekends')}</div>
      <fieldset className="look-row">
        <legend>Each session</legend>
        <div className="lang-row">
          {[30, 45, 60, 90].map(m => <button key={m} type="button" className="chip" aria-pressed={f.slotMin === m} onClick={() => set('slotMin', m)}>{m} min</button>)}
          <span className="faint" style={{ alignSelf: 'center', margin: '0 4px' }}>then a break of</span>
          {[5, 10, 15].map(m => <button key={m} type="button" className="chip" aria-pressed={f.breakMin === m} onClick={() => set('breakMin', m)}>{m} min</button>)}
        </div>
      </fieldset>
      <fieldset className="look-row">
        <legend>Subjects <small className="faint">(tap ★ for ones that need more time)</small></legend>
        <div className="subject-grid">
          {subjects.map((s, i) => (
            <div key={s.name} className={`subject ${s.on ? 'on' : ''}`}>
              <button type="button" className="subject-main" aria-pressed={s.on} onClick={() => setSubjects(subjects.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))}>
                <Icon name={s.on ? 'check' : 'plus'} />{s.name}<small>{syl[s.name] ? `${syl[s.name].length} chapters` : 'your own'}</small>
              </button>
              <button type="button" className="star" aria-pressed={s.weak} title="Needs more time" aria-label={`${s.name} needs more time`} onClick={() => setSubjects(subjects.map((x, j) => (j === i ? { ...x, weak: !x.weak, on: true } : x)))}>★</button>
            </div>
          ))}
        </div>
        <form className="row" style={{ marginTop: 10 }} onSubmit={e => { e.preventDefault(); const n = extra.trim(); if (n && !subjects.some(s => s.name.toLowerCase() === n.toLowerCase())) setSubjects([...subjects, { name: n, on: true, weak: false, custom: true }]); setExtra(''); }}>
          <input className="input" style={{ flex: 1, minWidth: 180 }} value={extra} onChange={e => setExtra(e.target.value)} placeholder="Add a subject: English, Hindi, Computer…" aria-label="Add a subject" />
          <button className="btn small">Add</button>
        </form>
      </fieldset>
      <div className="preview-box" aria-live="polite">
        {preview.length ? (
          <>
            <b>{preview.length} sessions over {f.days} days</b> for {chosen.length} subject{chosen.length === 1 ? '' : 's'} ({chapters} chapters).
            <div className="kinds">
              {['learn', 'revise', 'practice', 'mock', 'final'].map(k => count(k) > 0 && <span key={k} className={`kind k-${k}`}>{count(k)} {KIND[k].label.toLowerCase()}</span>)}
            </div>
            {count('learn') < chapters && chapters > 0 && <p className="faint" style={{ margin: 0 }}>Time is tight, so some sessions cover two chapters. Add hours or days for more revision.</p>}
          </>
        ) : <span className="muted">{chosen.length ? 'Add some study hours to see your plan.' : 'Pick at least one subject.'}</span>}
      </div>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="btn primary big" onClick={make} disabled={busy || !preview.length}>Make my timetable</button>
        {onCancel && <button className="btn ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </section>
  );
}

export function SlotRow({ slot, cls, onToggle }) {
  const nav = useNavigate();
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  const k = KIND[slot.kind];
  async function start() {
    setBusy(true);
    try {
      const d = await api.post('/sources/chapter', { cls, subject: slot.subject, chapter: slot.chapters[0] });
      nav(`/sources/${d.ids[0]}`);
    } catch (e) { notify(e.message); setBusy(false); }
  }
  const canStart = slot.chapters.length > 0 && !/: revise the syllabus$/.test(slot.chapters[0]);
  return (
    <li className={`slot k-${slot.kind} ${slot.done ? 'done' : ''}`}>
      <button className="tick" aria-pressed={slot.done} aria-label={slot.done ? 'Mark as not done' : 'Mark as done'} onClick={() => onToggle(slot)}><Icon name="check" /></button>
      <span className="slot-time">{slot.start}<small>{slot.end}</small></span>
      <span className="slot-main">
        <span className="slot-top"><span className={`kind k-${slot.kind}`}>{k.label}</span><b>{slot.subject}</b></span>
        <span className="slot-what">{slot.chapters.length ? slot.chapters.join(' + ') : k.tip}</span>
      </span>
      {canStart && !slot.done && <button className="btn small" onClick={start} disabled={busy}>{busy ? <span className="spinner" /> : 'Start'}</button>}
    </li>
  );
}

function Timetable({ tt, cls, onChange, onRemake }) {
  const today = localToday();
  const [showAll, setShowAll] = useState(false);
  const days = useMemo(() => {
    const m = new Map();
    for (const s of tt.slots) { if (!m.has(s.day)) m.set(s.day, []); m.get(s.day).push(s); }
    return [...m.entries()];
  }, [tt]);
  const done = tt.slots.filter(s => s.done).length;
  const upcoming = days.filter(([d]) => d >= today);
  const shown = showAll ? days : upcoming.slice(0, 7);
  async function toggle(slot) {
    const d = await api.patch(`/timetable/slots/${slot.id}`, { done: !slot.done });
    onChange(d.timetable);
    const dayDone = d.timetable.slots.filter(x => x.day === slot.day);
    if (!slot.done && dayDone.every(x => x.done)) confetti({ count: 90 });
  }
  return (
    <section className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h2 style={{ margin: 0 }}>Your timetable</h2>
          <span className="faint">{fmtDay(days[0][0], { day: 'numeric', month: 'short' })} to {fmtDay(days[days.length - 1][0], { day: 'numeric', month: 'short' })} · {done} of {tt.slots.length} sessions done</span>
        </div>
        <div className="row">
          <button className="btn small" onClick={() => window.print()}>Print</button>
          <button className="btn small" onClick={onRemake}>Change it</button>
        </div>
      </div>
      <div className="meter big-meter"><span style={{ width: `${(done / tt.slots.length) * 100}%` }} /></div>
      {!upcoming.length && <p className="note">This timetable has finished. Make a new one for the days ahead.</p>}
      {shown.map(([day, slots]) => (
        <div key={day} className={`tt-day ${day === today ? 'today' : ''} ${day < today ? 'past' : ''}`}>
          <h3>{day === today ? 'Today' : fmtDay(day, { weekday: 'long', day: 'numeric', month: 'short' })}<small>{slots.filter(s => s.done).length}/{slots.length}</small></h3>
          <ul className="slots">{slots.map(s => <SlotRow key={s.id} slot={s} cls={cls} onToggle={toggle} />)}</ul>
        </div>
      ))}
      {!showAll && days.length > shown.length && <div><button className="btn" onClick={() => setShowAll(true)}>Show all {days.length} days</button></div>}
    </section>
  );
}

export default function Boards() {
  const { user } = useApp();
  const dialog = useDialog();
  const { data, setData, reload } = useLoad('/boards');
  const [making, setMaking] = useState(false);
  if (!data) return <Loading />;
  const { board } = data;
  return (
    <div className="boards">
      <div className="page-head">
        <h1>Boards</h1>
        <Link className="btn ghost small" to="/settings">Class {user.prefs.cls || '?'} · {user.prefs.level || 'CBSE'}</Link>
      </div>
      {board ? <Countdown board={board} /> : (
        <p className="note">Set your class to 10 or 12 in <Link to="/settings">Settings</Link> for a board countdown, or add your date sheet below. The timetable works for any class.</p>
      )}
      {data.timetable && !making
        ? <Timetable tt={data.timetable} cls={data.cls} onChange={tt => setData({ ...data, timetable: tt })} onRemake={async () => {
            if (await dialog.confirm({ title: 'Make a new timetable?', body: 'Your current timetable and its ticks are replaced. Your settings are kept so you can adjust them.', confirm: 'Change it' })) setMaking(true);
          }} />
        : <Maker data={data} onMade={tt => { setData({ ...data, timetable: tt }); setMaking(false); }} onCancel={data.timetable ? () => setMaking(false) : null} />}
      <DateSheet board={board || { papers: [], estimated: true, date: '' }} onSaved={() => reload()} />
    </div>
  );
}
