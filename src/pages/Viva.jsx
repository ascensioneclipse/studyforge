// Live viva: the examiner asks out loud, listens, notices when you stop talking, reacts and asks the next
// question. Made for phones: press start once, then just talk.
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApp, useLoad } from '../ctx.js';
import Icon from '../components/Icon.jsx';
import Loading from '../components/Loading.jsx';
import { speak, stopSpeaking, listen, canListen, liveListening } from '../speech.js';
import { Score } from '../motion.jsx';

const LANG = { English: 'en-IN', Hindi: 'hi-IN', Hinglish: 'en-IN', Tamil: 'ta-IN', Bengali: 'bn-IN', Urdu: 'ur-IN', Marathi: 'mr-IN', Telugu: 'te-IN', Gujarati: 'gu-IN', Kannada: 'kn-IN', Malayalam: 'ml-IN', Punjabi: 'pa-IN' };
const SILENCE_MS = 2600;
const SAY = {
  repeat: /^(please )?(repeat|say (it|that) again|repeat (the|that) question|pardon|sorry\??)\.?$/i,
  skip: /^(skip|pass|next( question)?|i (don'?t|do not) know)\.?$/i,
  end: /^(stop|end|finish)( the)?( viva)?\.?$/i,
};

export default function Viva() {
  const { id } = useParams();
  const { user, notify } = useApp();
  const { data } = useLoad(`/sources/${id}`);
  const [total, setTotal] = useState(6);
  const [phase, setPhase] = useState('setup'); // setup | speaking | listening | thinking | paused | done
  const [question, setQuestion] = useState('');
  const [said, setSaid] = useState('');      // what the examiner is saying now
  const [heard, setHeard] = useState('');    // the live transcript
  const [typed, setTyped] = useState('');
  const [log, setLog] = useState([]);        // [{q, a, score, feedback}]
  const [closing, setClosing] = useState('');
  const [error, setError] = useState('');
  const [talking, setTalking] = useState(false);
  const talkTimer = useRef(null);
  const run = useRef(0), rec = useRef(null), silence = useRef(null), heardRef = useRef(''), logRef = useRef([]), qRef = useRef(''), wake = useRef(null);
  const auto = liveListening();
  const lang = LANG[user.prefs?.language] || 'en-IN';

  useEffect(() => () => halt(), []);
  const setLogBoth = l => { logRef.current = l; setLog(l); };

  function halt() {
    run.current++;
    clearTimeout(silence.current);
    stopSpeaking();
    rec.current?.stop().catch?.(() => {});
    rec.current = null;
    wake.current?.release?.().catch(() => {});
    wake.current = null;
  }
  async function keepAwake() {
    try { wake.current = await navigator.wakeLock?.request('screen'); } catch {}
  }

  async function say(text, token) {
    setPhase('speaking'); setSaid(text);
    await speak(text);
    return token === run.current;
  }
  function startListening(token) {
    if (token !== run.current) return;
    setPhase('listening'); setHeard(''); heardRef.current = ''; setTyped('');
    if (!canListen()) return;
    rec.current = listen(t => {
      if (token !== run.current) return;
      heardRef.current = t; setHeard(t);
      setTalking(true); clearTimeout(talkTimer.current); talkTimer.current = setTimeout(() => setTalking(false), 700);
      if (!auto) return;
      clearTimeout(silence.current);
      if (t.trim()) silence.current = setTimeout(() => answer(null, token), SILENCE_MS);
    }, lang);
  }
  async function stopListening() {
    clearTimeout(silence.current);
    const r = rec.current; rec.current = null;
    const final = r ? await r.stop() : '';
    return (final && final.length >= heardRef.current.length ? final : heardRef.current).trim();
  }

  async function ask(text, token) {
    if (await say(text, token)) startListening(token);
  }
  async function turn(history, token) {
    setPhase('thinking'); setError('');
    try {
      const t = await api.post('/viva', { source_id: Number(id), history: history.map(({ q, a }) => ({ q, a })), total });
      if (token !== run.current) return;
      let next = history;
      if (history.length) {
        next = history.map((h, i) => i === history.length - 1 ? { ...h, score: t.score ?? 0, feedback: t.feedback } : h);
        setLogBoth(next);
      }
      if (!t.question) {
        setClosing(t.closing);
        const score = next.reduce((a, h) => a + (h.score || 0), 0);
        api.post('/vivas', { source_id: Number(id), title: data.source.title, score, out_of: next.length * 5 }).catch(() => {});
        await say([t.feedback, t.closing].filter(Boolean).join(' '), token);
        if (token === run.current) { setPhase('done'); wake.current?.release?.().catch(() => {}); }
        return;
      }
      qRef.current = t.question; setQuestion(t.question);
      await ask([t.feedback, t.question].filter(Boolean).join(' '), token);
    } catch (e) {
      if (token !== run.current) return;
      setError(e.message); setPhase('paused');
    }
  }

  async function answer(forced, token = run.current) {
    if (token !== run.current) return;
    const spoken = forced ?? ((await stopListening()) || typed.trim());
    if (token !== run.current) return;
    if (SAY.end.test(spoken)) return end();
    if (SAY.repeat.test(spoken)) return ask(qRef.current, token);
    if (!spoken) return startListening(token);
    const a = SAY.skip.test(spoken) ? "I don't know." : spoken;
    const next = [...logRef.current, { q: qRef.current, a }];
    setLogBoth(next); setHeard('');
    turn(next, token);
  }

  function start() {
    halt();
    const token = run.current;
    setLogBoth([]); setClosing(''); setQuestion(''); qRef.current = '';
    keepAwake();
    turn([], token);
  }
  function pause() { halt(); setPhase('paused'); }
  function resume() {
    const token = ++run.current;
    keepAwake();
    if (error || !qRef.current) { setError(''); return turn(logRef.current, token); }
    ask(qRef.current, token);
  }
  async function end() {
    halt();
    if (!logRef.current.length) return setPhase('setup');
    setPhase('done');
  }

  if (!data) return <Loading />;
  const src = data.source;
  const score = log.reduce((a, h) => a + (h.score || 0), 0);
  const marked = log.filter(h => h.score != null);

  if (phase === 'setup') return (
    <div className="viva">
      <Link to={`/sources/${id}`} className="faint">← {src.title}</Link>
      <div className="viva-card">
        <div className="orb idle"><Icon name="oral" /></div>
        <h1>Viva</h1>
        <p className="muted">An examiner asks you questions out loud about <b>{src.title}</b>. Answer by speaking. When you stop talking it moves on, reacts to what you said and asks the next question, easier or harder depending on how you did.</p>
        {!canListen() && <p className="note">This browser cannot listen, so you will type your answers. Chrome on Android and Edge can listen.</p>}
        <fieldset className="look-row">
          <legend>Questions</legend>
          <div className="lang-row">{[4, 6, 10].map(n => <button key={n} type="button" className="chip" aria-pressed={total === n} onClick={() => setTotal(n)}>{n}</button>)}</div>
        </fieldset>
        <button className="btn primary big" onClick={start} disabled={src.status !== 'ready'}><Icon name="mic" />Start viva</button>
        <p className="faint">Say “repeat” to hear a question again, “skip” if you don’t know, or “stop” to end.</p>
      </div>
    </div>
  );

  if (phase === 'done') return (
    <div className="viva">
      <div className="viva-card">
        <Score value={score} max={marked.length * 5} />
        <h1>Viva finished</h1>
        {closing && <p>{closing}</p>}
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn primary" onClick={start}>Another viva</button>
          <Link className="btn" to={`/sources/${id}`}>Back to notes</Link>
        </div>
      </div>
      {log.map((h, k) => (
        <div key={k} className="sheet viva-review">
          <div className="q-count">Question {k + 1}{h.score != null ? ` · ${h.score}/5` : ''}</div>
          <p className="question">{h.q}</p>
          <p className="muted"><b>You said:</b> {h.a}</p>
          {h.feedback && <p style={{ margin: 0 }}>{h.feedback}</p>}
        </div>
      ))}
    </div>
  );

  const status = { speaking: 'Examiner is speaking', listening: auto ? 'Listening. Stop talking when you are done.' : 'Listening', thinking: 'Thinking…', paused: 'Paused' }[phase];
  return (
    <div className="viva live">
      <div className="viva-top">
        <span className="q-count">Question {Math.min(log.length + (phase === 'thinking' ? 0 : 1), total)} of {total}</span>
        <button className="btn small ghost" onClick={end}>End</button>
      </div>
      <div className="viva-card">
        <div className={`orb ${phase} ${phase === 'listening' && !talking ? 'quiet' : ''}`} aria-hidden="true">
          {phase === 'speaking' || phase === 'listening' ? <span className="voice-bars"><i /><i /><i /><i /><i /></span> : <Icon name={phase === 'thinking' ? 'refresh' : 'pause'} />}
        </div>
        <p className="viva-status" role="status">{status}</p>
        <p className="viva-q" key={question}>{phase === 'speaking' ? said : question || ' '}</p>
        {phase === 'listening' && (
          <>
            <p className="viva-heard">{heard || (canListen() ? '…' : '')}</p>
            {!canListen() || !auto ? (
              <textarea className="input" value={typed} onChange={e => setTyped(e.target.value)} placeholder={canListen() ? 'Or type your answer' : 'Type your answer'} aria-label="Your answer" />
            ) : null}
          </>
        )}
        {error && <p className="error">{error}</p>}
      </div>
      <div className="viva-controls">
        {phase === 'listening' && <button className="btn primary big" onClick={() => answer()}><Icon name="check" />Done answering</button>}
        {phase === 'listening' && <button className="btn" onClick={() => { stopListening(); answer("I don't know."); }}>I don't know</button>}
        {(phase === 'listening' || phase === 'speaking') && <button className="btn" onClick={() => { const t = ++run.current; clearTimeout(silence.current); rec.current?.stop(); rec.current = null; ask(qRef.current, t); }}><Icon name="refresh" />Repeat</button>}
        {phase === 'paused'
          ? <button className="btn primary big" onClick={resume}><Icon name="play" />{error ? 'Try again' : 'Resume'}</button>
          : <button className="btn ghost" onClick={pause}><Icon name="pause" />Pause</button>}
      </div>
    </div>
  );
}
