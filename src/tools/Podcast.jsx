import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { speak, stopSpeaking, prefetch } from '../speech.js';

const NAMES = { A: 'Asha', B: 'Kabir' };
export default function Podcast({ data, progress, save }) {
  const turns = data.turns;
  const [at, setAt] = useState(Math.min(progress.turn || 0, turns.length - 1));
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const session = useRef(0);
  const listRef = useRef();

  useEffect(() => () => { session.current++; stopSpeaking(); }, []);
  useEffect(() => { listRef.current?.querySelector('.now')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [at]);

  async function playFrom(start) {
    const my = ++session.current;
    stopSpeaking();
    setPlaying(true);
    for (let i = start; i < turns.length; i++) {
      if (session.current !== my) return;
      setAt(i);
      if (i % 4 === 0) save({ turn: i, fraction: i / turns.length });
      if (turns[i + 1]) prefetch(turns[i + 1].text, turns[i + 1].speaker === 'B' ? 'B' : 'A');
      await speak(turns[i].text, { voice: turns[i].speaker === 'B' ? 'B' : 'A', rate });
    }
    if (session.current === my) { setPlaying(false); setAt(0); save({ turn: 0, fraction: 1, completed: true }); }
  }
  function pause() { session.current++; stopSpeaking(); setPlaying(false); save({ turn: at, fraction: at / turns.length }); }

  return (
    <div className="reader">
      <div className="player">
        <button className="btn ghost" onClick={() => playFrom(Math.max(0, at - 1))} aria-label="Previous line"><Icon name="prev" /></button>
        <button className="btn" onClick={() => (playing ? pause() : playFrom(at))} aria-label={playing ? 'Pause' : 'Play'}><Icon name={playing ? 'pause' : 'play'} />{playing ? 'Pause' : at ? 'Resume' : 'Play'}</button>
        <button className="btn ghost" onClick={() => playFrom(Math.min(turns.length - 1, at + 1))} aria-label="Next line"><Icon name="next" /></button>
        <div className="bar"><span style={{ width: `${(at / turns.length) * 100}%` }} /></div>
        <label className="sr" htmlFor="rate">Speed</label>
        <select id="rate" value={rate} onChange={e => setRate(Number(e.target.value))}>
          {[0.8, 1, 1.15, 1.3, 1.5].map(r => <option key={r} value={r}>{r}×</option>)}
        </select>
      </div>
      <ol className="transcript" ref={listRef}>
        {turns.map((t, i) => (
          <li key={i} className={i === at ? 'now' : ''} onClick={() => playFrom(i)}>
            <span className={`who ${t.speaker === 'B' ? 'B' : ''}`}>{NAMES[t.speaker] || t.speaker}</span>
            <span>{t.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
