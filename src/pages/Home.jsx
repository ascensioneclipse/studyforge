import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { daysUntil, fmtDay } from '../api.js';
import { useApp, useLoad } from '../ctx.js';
import Icon, { Glyph } from '../components/Icon.jsx';
import StepRow from '../components/StepRow.jsx';
import AddSource from '../components/AddSource.jsx';
import { SourceList, itemProgress } from '../components/Lists.jsx';
import { TOOL_INFO } from '../api.js';
import Loading from '../components/Loading.jsx';
import { SideExtras } from '../components/Side.jsx';
import { Countdown, SlotRow } from './Boards.jsx';
import { api } from '../api.js';
import { useCountUp } from '../motion.jsx';

let calendarShown = false; // the tear-off animation plays once per visit, not on every return to Home
function Calendar({ exam, today }) {
  const [animate] = useState(() => !calendarShown);
  calendarShown = true;
  if (!exam) {
    return (
      <Link to="/exams?new=1" className="calendar blank">
        <div className="bar">No test planned</div>
        <div className="num">?</div>
        <div className="exam">Add your next test and get a plan for every day until it.</div>
      </Link>
    );
  }
  const n = daysUntil(exam.test_date, today);
  const pct = exam.total ? Math.round((exam.done / exam.total) * 100) : 0;
  return (
    <Link to={`/exams/${exam.id}`} className={`calendar ${animate ? 'tear' : ''}`} aria-label={`${n} days to ${exam.title}`}>
      <div className="holes"><i /><i /></div>
      <div className="bar">{fmtDay(exam.test_date, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
      <div className="num">{n}</div>
      <div className="unit">{n === 0 ? 'Test is today' : n === 1 ? 'day to go' : 'days to go'}</div>
      <div className="exam">{exam.title}</div>
      <div className="prog" title={`${pct}% of the plan done`}><span style={{ width: `${pct}%` }} /></div>
    </Link>
  );
}

export default function Home() {
  const { user, notify, look, narrow } = useApp();
  const nav = useNavigate();
  const [adding, setAdding] = useState(false);
  const { data, reload } = useLoad('/home', { poll: d => d.sources.some(s => s.status === 'processing') || d.exam?.status === 'pending' });
  if (!data) return <Loading />;
  const left = data.todaySteps.filter(s => !s.done_at).length;
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <div className="page-head">
        <h1>{hello}, {(user.name || 'there').split(' ')[0]}</h1>
        <div className="row">
          <button className="btn" onClick={() => setAdding(true)}><Icon name="upload" />Add notes</button>
          <Link className="btn primary" to="/exams?new=1"><Icon name="exam" />Plan a test</Link>
          {narrow && <button className="btn" onClick={() => window.dispatchEvent(new Event('sf-search'))} aria-label="Search">Search</button>}
        </div>
      </div>
      {data.board && !data.board.hidden && (
        <Link to="/boards" className="board-strip">
          <Countdown board={data.board} compact />
          <span className="btn small">{data.todaySlots.length || data.hasTimetable ? 'Timetable' : 'Make a timetable'}</span>
        </Link>
      )}
      {narrow && (look.focus || look.quote) && <SideExtras notify={notify} look={look} />}

      <div className="home-top">
        <Calendar exam={data.exam} today={data.today} />
        <div className="stack" style={{ gap: 24 }}>
          <div className="row" style={{ gap: 24, alignItems: 'flex-end' }}>
            <div>
              <div className="streak-n"><Count n={data.streak} />{data.streak > 0 && <span className="streak-flame" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 2-5 5-5 8 0 4 3 7 7 7z" stroke="var(--red)" strokeWidth="1.8" /></svg></span>}</div>
              <div className="muted">day streak</div>
            </div>
            <div className="week" aria-label="Days you studied this week">
              {data.week.map((d, k) => (
                <div key={d.day} className={d.active ? 'on' : ''}><i style={{ animationDelay: `${k * 70}ms` }} />{fmtDay(d.day, { weekday: 'narrow' })}</div>
              ))}
            </div>
          </div>
          <section className="sheet" style={{ padding: '16px 20px' }}>
            <h2 style={{ marginBottom: 4 }}>Today</h2>
            {data.exam?.status === 'pending' && <p className="waiting" style={{ padding: '10px 0' }}><span className="spinner" /> Making your plan. This takes about a minute.</p>}
            {data.todaySlots.length > 0 && (
              <>
                <p className="faint">From your timetable · {data.todaySlots.filter(x => x.done).length} of {data.todaySlots.length} done</p>
                <ul className="slots">{data.todaySlots.map(x => <SlotRow key={x.id} slot={x} cls={user.prefs.cls} onToggle={async slot => { await api.patch(`/timetable/slots/${slot.id}`, { done: !slot.done }); reload(); }} />)}</ul>
              </>
            )}
            {data.todaySteps.length ? (
              <>
                <p className="faint">{left ? `${left} step${left > 1 ? 's' : ''} left, about ${left * 20} minutes.` : 'All done for today. Nice work.'}</p>
                <ul className="steps">{data.todaySteps.map(s => <StepRow key={s.id} step={s} onChange={reload} showExam={data.exams.length > 1} />)}</ul>
              </>
            ) : data.exam?.status !== 'pending' && !data.todaySlots.length && (
              <p className="muted" style={{ margin: 0 }}>{data.exam ? 'Nothing planned for today.' : 'Plan a test and your daily steps appear here.'} Or <Link to="/ask">ask a question</Link>.</p>
            )}
          </section>
        </div>
      </div>

      {data.inProgress.length > 0 && (
        <section className="section">
          <h2>Pick up where you left off</h2>
          <div className="cards">
            {data.inProgress.map(it => (
              <Link key={it.id} to={`/items/${it.id}`} className="card-link">
                <div className="row"><Glyph tool={it.tool} /><span className="faint">{TOOL_INFO[it.tool].name}</span></div>
                <b>{it.title}</b>
                <div className="meter"><span style={{ width: `${Math.round(itemProgress(it) * 100)}%` }} /></div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <div className="page-head" style={{ marginBottom: 8 }}><h2 style={{ margin: 0 }}>Recent notes</h2><Link to="/library">All notes</Link></div>
        {data.sources.length ? <div className="sheet" style={{ padding: '4px 18px' }}><SourceList sources={data.sources} /></div> : (
          <div className="empty">
            <h3>Start with one chapter</h3>
            <p>Snap your notebook pages, upload a PDF, paste a YouTube lesson, or pick an NCERT chapter. Then turn it into any of the 8 study tools.</p>
            <button className="btn primary" onClick={() => setAdding(true)}><Icon name="upload" />Add notes</button>
          </div>
        )}
      </section>
      {adding && <AddSource onClose={() => setAdding(false)} onAdded={ids => { setAdding(false); ids.length === 1 ? nav(`/sources/${ids[0]}`) : reload(); }} />}
    </>
  );
}

function Count({ n }) { return useCountUp(n, 700); }
