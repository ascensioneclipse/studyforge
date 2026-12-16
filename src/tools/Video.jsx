import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import Md, { cleanSvg } from '../components/Md.jsx';
import { speak, stopSpeaking } from '../speech.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
// Plays scenes one after another: bullets appear while the narration is read out.
export default function Video({ data, progress, save }) {
  const scenes = data.scenes;
  const svgs = useMemo(() => scenes.map(s => cleanSvg(s.svg)), [scenes]);
  const [at, setAt] = useState(Math.min(progress.scene || 0, scenes.length - 1));
  const [shown, setShown] = useState(99);
  const [playing, setPlaying] = useState(false);
  const [captions, setCaptions] = useState(true);
  const session = useRef(0);
  useEffect(() => () => { session.current++; stopSpeaking(); }, []);

  async function playFrom(start) {
    const my = ++session.current;
    stopSpeaking();
    setPlaying(true);
    for (let i = start; i < scenes.length; i++) {
      if (session.current !== my) return;
      setAt(i); setShown(0);
      save({ scene: i, fraction: i / scenes.length });
      const s = scenes[i];
      const n = (s.bullets || []).length;
      const talk = speak(s.narration || s.title);
      for (let b = 1; b <= n; b++) { await sleep(b === 1 ? 600 : 1800); if (session.current !== my) return; setShown(b); }
      await talk;
      if (session.current !== my) return;
      await sleep(500);
    }
    if (session.current === my) { setPlaying(false); setShown(99); save({ scene: 0, fraction: 1, completed: true }); }
  }
  function pause() { session.current++; stopSpeaking(); setPlaying(false); setShown(99); }
  function go(i) { if (playing) playFrom(i); else { setAt(i); setShown(99); } }

  const s = scenes[at];
  return (
    <div className="stack" style={{ maxWidth: 960 }}>
      <div className={`stage ${svgs[at] ? '' : 'nosvg'}`} aria-live="polite">
        <span className="sceneno">{at + 1} / {scenes.length}</span>
        <div>
          <h2>{s.title}</h2>
          <ul>{(s.bullets || []).map((b, i) => <li key={i} className={i < shown ? 'in' : ''}><Md inline>{b}</Md></li>)}</ul>
        </div>
        {svgs[at] && <div className="art" dangerouslySetInnerHTML={{ __html: svgs[at] }} />}
        {captions && playing && <div className="caption">{s.narration}</div>}
      </div>
      <div className="player">
        <button className="btn ghost" onClick={() => go(Math.max(0, at - 1))} aria-label="Previous scene"><Icon name="prev" /></button>
        <button className="btn" onClick={() => (playing ? pause() : playFrom(at))}><Icon name={playing ? 'pause' : 'play'} />{playing ? 'Pause' : 'Play'}</button>
        <button className="btn ghost" onClick={() => go(Math.min(scenes.length - 1, at + 1))} aria-label="Next scene"><Icon name="next" /></button>
        <div className="bar"><span style={{ width: `${((at + (playing ? 0.5 : 0)) / scenes.length) * 100}%` }} /></div>
        <label className="row" style={{ gap: 6, fontSize: '.9rem' }}><input type="checkbox" checked={captions} onChange={e => setCaptions(e.target.checked)} />Captions</label>
      </div>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Read the whole script</summary>
        <ol>{scenes.map((sc, i) => <li key={i} style={{ marginBottom: 8 }}><b>{sc.title}.</b> {sc.narration}</li>)}</ol>
      </details>
    </div>
  );
}
