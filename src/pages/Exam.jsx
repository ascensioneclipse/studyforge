import { useNavigate, useParams } from 'react-router-dom';
import { api, daysUntil, fmtDay, localToday } from '../api.js';
import { useApp, useLoad } from '../ctx.js';
import StepRow from '../components/StepRow.jsx';
import Icon from '../components/Icon.jsx';

export default function Exam() {
  const { id } = useParams();
  const nav = useNavigate();
  const { notify } = useApp();
  const { data, error, reload } = useLoad(`/exams/${id}`, { poll: d => d.exam.status === 'pending' });
  if (error) return <p className="error">{error}</p>;
  if (!data) return <div className="waiting"><span className="spinner" /></div>;
  const { exam, steps } = data;
  const today = localToday();
  const days = [...new Set(steps.map(s => s.day))].sort();
  const n = daysUntil(exam.test_date);

  async function move() {
    const d = prompt('New test date (YYYY-MM-DD)', exam.test_date);
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    await api.patch(`/exams/${exam.id}`, { test_date: d }); notify('Plan spread over the new dates'); reload();
  }
  async function remove() {
    if (!confirm(`Delete the plan for "${exam.title}"? What you made in it stays in My notes.`)) return;
    await api.del(`/exams/${exam.id}`); nav('/exams');
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{exam.title}</h1>
          <p className="muted" style={{ margin: 0 }}>{fmtDay(exam.test_date, { weekday: 'long', day: 'numeric', month: 'long' })} · {n > 1 ? `${n} days to go` : n === 1 ? 'Tomorrow' : n === 0 ? 'Today' : 'Done'} · {exam.done} of {exam.total} steps done</p>
        </div>
        <div className="row">
          <button className="btn ghost small" onClick={move}>Change date</button>
          <button className="btn ghost small danger" onClick={remove}><Icon name="trash" />Delete</button>
        </div>
      </div>
      {exam.status === 'pending' && <div className="waiting"><span className="spinner" /><div><b>Making your plan…</b><div className="faint">Reading the chapters and spreading about 20 minutes of work over each day.</div></div></div>}
      {exam.status === 'error' && <div className="error">{exam.error} <button className="btn small" onClick={async () => { await api.post(`/exams/${exam.id}/retry`); reload(); }}>Try again</button></div>}
      {exam.status === 'ready' && (
        <>
          <p className="faint">Miss a day and whatever is left moves forward on its own.</p>
          <div className="days">
            {days.map(d => (
              <section key={d} className={`day sheet ${d === today ? 'today' : ''} ${d < today ? 'past' : ''}`} style={{ padding: '14px 20px' }}>
                <h3>{fmtDay(d, { weekday: 'long', day: 'numeric', month: 'short' })}</h3>
                <ul className="steps">{steps.filter(s => s.day === d).map(s => <StepRow key={s.id} step={s} onChange={reload} />)}</ul>
              </section>
            ))}
            <div className="test-day">{fmtDay(exam.test_date, { weekday: 'long', day: 'numeric', month: 'short' })}: {exam.title}. Good luck.</div>
          </div>
        </>
      )}
    </>
  );
}
