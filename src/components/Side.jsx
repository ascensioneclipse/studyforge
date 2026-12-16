// Small things that live in the sidebar: a line to keep going, and a focus timer.
import { useEffect, useRef, useState } from 'react';
import { getSetting, setSetting, today, markActive } from '../core/db.js';
import Icon from './Icon.jsx';
import { confetti } from '../motion.jsx';

const QUOTES = [
  ['Arise, awake, and stop not till the goal is reached.', 'Swami Vivekananda'],
  ['Education is the most powerful weapon which you can use to change the world.', 'Nelson Mandela'],
  ['Dream is not that which you see while sleeping, it is something that does not let you sleep.', 'A. P. J. Abdul Kalam'],
  ['The roots of education are bitter, but the fruit is sweet.', 'Aristotle (attributed)'],
  ['It always seems impossible until it is done.', 'Nelson Mandela (attributed)'],
  ['Small daily improvements add up to big results.', null],
  ['Close the book and say it out loud. If you can explain it, you know it.', null],
  ['Twenty focused minutes beat two distracted hours.', null],
  ['A mistake in practice is a mark saved in the exam.', null],
  ['Revise today what you learnt yesterday. Your memory will thank you.', null],
  ['Start with the chapter you are avoiding. The rest feels easy after.', null],
  ['Sleep is part of studying: memories settle while you rest.', null],
  ['Write the formula from memory before you look it up.', null],
  ['Ask “why?” twice. The second answer is where understanding lives.', null],
  ['Past papers show you what the examiner wants. Do one this week.', null],
  ['Drink some water, sit up straight, one more page.', null],
  ['You do not have to be fast. You just have to keep going.', null],
  ['Teach it to a friend, even an imaginary one.', null],
  ['Mark the hard questions and come back. Leaving is not losing.', null],
  ['Every topper was once confused by this same chapter.', null],
  ['Phone in another room, timer on, go.', null],
  ['Draw it. A rough diagram remembers more than a page of words.', null],
  ['Mix your subjects: switching keeps your brain awake.', null],
  ['Progress, not perfection.', null],
];
const dayIndex = () => Math.floor(Date.now() / 864e5);

export function Quote() {
  const [i, setI] = useState(() => dayIndex() % QUOTES.length);
  const [text, who] = QUOTES[i];
  return (
    <figure className="side-card quote">
      <blockquote>{text}</blockquote>
      <figcaption>
        <span>{who ? `— ${who}` : 'Study tip'}</span>
        <button className="icon-btn" onClick={() => setI((i + 1) % QUOTES.length)} aria-label="Show another quote" title="Another one"><Icon name="refresh" /></button>
      </figcaption>
    </figure>
  );
}

// ---------- Focus timer ----------
const LENGTHS = [15, 25, 45, 60];
const loadTimer = () => { try { return JSON.parse(localStorage.getItem('sf_focus')) || null; } catch { return null; } };
const fresh = (len = 25, kind = 'focus') => ({ kind, len, endAt: null, left: len * 60 });
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export async function focusMinutes(day = today()) { return Number(await getSetting(`focus:${day}`, 0)) || 0; }

function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [660, 880, 990].forEach((f, k) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime + k * 0.22;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.start(t); o.stop(t + 0.55);
    });
  } catch {}
}

export function FocusTimer({ notify }) {
  const [t, setT] = useState(() => loadTimer() || fresh());
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(0);
  const title = useRef(document.title);
  const left = t.endAt ? Math.max(0, (t.endAt - now) / 1000) : t.left;
  const running = !!t.endAt;

  const save = next => { setT(next); localStorage.setItem('sf_focus', JSON.stringify(next)); };
  useEffect(() => { focusMinutes().then(setDone); }, []);
  useEffect(() => {
    if (!running) { document.title = title.current; return; }
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [running]);
  useEffect(() => {
    if (!running) return;
    document.title = `${fmt(left)} ${t.kind === 'focus' ? 'Focus' : 'Break'} · StudyForge`;
    if (left > 0) return;
    chime();
    if (t.kind === 'focus') {
      (async () => {
        const m = (await focusMinutes()) + t.len;
        await setSetting(`focus:${today()}`, m);
        await markActive();
        setDone(m);
      })();
      notify?.(`Focus session done: ${t.len} minutes. Take a 5 minute break.`);
      confetti({ x: 0.12, y: 0.8, count: 70 });
      save(fresh(5, 'break'));
    } else {
      notify?.('Break over. Ready for another session?');
      save(fresh(t.focusLen || 25));
    }
  }, [now, running]);

  const start = () => { setNow(Date.now()); save({ ...t, endAt: Date.now() + left * 1000 }); };
  const pause = () => save({ ...t, endAt: null, left });
  const reset = () => save(fresh(t.kind === 'focus' ? t.len : (t.focusLen || 25)));
  const pct = 100 - (left / (t.len * 60)) * 100;

  return (
    <section className={`side-card focus ${t.kind} ${running ? 'running' : ''}`} aria-label="Focus timer">
      <div className="focus-top">
        <b>{t.kind === 'focus' ? 'Focus' : 'Break'}</b>
        {!running && t.kind === 'focus' && t.left === t.len * 60 && (
          <select className="focus-len" aria-label="Session length" value={t.len} onChange={e => save(fresh(Number(e.target.value)))}>
            {LENGTHS.map(l => <option key={l} value={l}>{l} min</option>)}
          </select>
        )}
      </div>
      <div className="focus-time" aria-live="off">{fmt(left)}</div>
      <div className="focus-bar"><i style={{ width: `${pct}%` }} /></div>
      <div className="focus-btns">
        {running
          ? <button className="btn small" onClick={pause}><Icon name="pause" />Pause</button>
          : <button className="btn small primary" onClick={start}><Icon name="play" />{t.left === t.len * 60 ? 'Start' : 'Resume'}</button>}
        <button className="icon-btn" onClick={reset} aria-label="Reset timer" title="Reset"><Icon name="refresh" /></button>
        {t.kind === 'break' && !running && <button className="btn small ghost" onClick={() => save(fresh(t.focusLen || 25))}>Skip</button>}
      </div>
      <p className="faint focus-today">{done ? `${done} min focused today` : 'No focus time yet today'}</p>
    </section>
  );
}

// Desktop shows these in the sidebar; phones show them on Home. Only one copy is ever mounted.
export function useNarrow() {
  const q = '(max-width: 820px)';
  const [narrow, setNarrow] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setNarrow(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return narrow;
}
export function SideExtras({ notify, look }) {
  return (
    <div className="side">
      {look.focus && <FocusTimer notify={notify} />}
      {look.quote && <Quote />}
    </div>
  );
}
