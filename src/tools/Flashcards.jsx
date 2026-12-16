import { useEffect, useMemo, useState } from 'react';
import Md from '../components/Md.jsx';
import { speak, stopSpeaking } from '../speech.js';
import Icon from '../components/Icon.jsx';
import { motionOn } from '../motion.jsx';

// Leitner boxes: a card you knew moves up a box and comes back less often; one you missed goes back to box 0.
export default function Flashcards({ data, progress, save }) {
  const cards = data.cards;
  const [box, setBox] = useState(progress.box || {});
  const [flipped, setFlipped] = useState(false);
  const [round, setRound] = useState(0);
  const queue = useMemo(() => {
    const order = cards.map((_, i) => i).filter(i => (box[i] || 0) < 2);
    return order.sort((a, b) => (box[a] || 0) - (box[b] || 0) || a - b);
  }, [round]);
  const [pos, setPos] = useState(0);
  const [leaving, setLeaving] = useState('');
  const idx = queue[pos];
  const mastered = cards.filter((_, i) => (box[i] || 0) >= 2).length;

  useEffect(() => {
    const key = e => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.code === 'Space') { e.preventDefault(); setFlipped(f => !f); }
      if (flipped && e.key === '1') rate(false);
      if (flipped && e.key === '2') rate(true);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  function rate(knew) {
    if (leaving) return;
    stopSpeaking();
    if (motionOn()) { setLeaving(knew ? 'right' : 'left'); setTimeout(() => { setLeaving(''); apply(knew); }, 280); }
    else apply(knew);
  }
  function apply(knew) {
    const nb = { ...box, [idx]: knew ? (box[idx] || 0) + 1 : 0 };
    setBox(nb);
    setFlipped(false);
    const m = cards.filter((_, i) => (nb[i] || 0) >= 2).length;
    save({ box: nb, fraction: m / cards.length, completed: m === cards.length || undefined, reviews: (progress.reviews || 0) + 1 });
    if (pos + 1 >= queue.length) { setRound(r => r + 1); setPos(0); } else setPos(pos + 1);
  }
  function reset() { setBox({}); setPos(0); setRound(r => r + 1); save({ box: {}, fraction: 0, completed: false }); }

  if (idx === undefined) {
    return (
      <div className="sheet reader">
        <h2>All {cards.length} cards learned</h2>
        <p className="muted">Each card was right twice in a row. Come back in a day or two to keep them fresh.</p>
        <button className="btn primary" onClick={reset}>Study all again</button>
      </div>
    );
  }
  const card = cards[idx];
  return (
    <div className="stack" style={{ maxWidth: 620 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="q-count">{mastered} of {cards.length} learned</span>
        <div className="meter" style={{ width: 160 }}><span style={{ width: `${(mastered / cards.length) * 100}%` }} /></div>
      </div>
      <div className="flash-wrap">
        <div key={`${round}-${pos}`} className={leaving ? `leave-${leaving}` : 'deal'}>
        <button className={`flash ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped(!flipped)} aria-label={flipped ? 'Show question' : 'Show answer'}>
          <div className="front"><small>Question</small><Md>{card.front}</Md></div>
          <div className="back"><small>Answer</small><Md>{card.back}</Md></div>
        </button>
        </div>
      </div>
      {flipped ? (
        <div className="row">
          <button className="btn" style={{ flex: 1, borderColor: 'var(--red)', color: 'var(--red)' }} onClick={() => rate(false)}>Didn't know it <span className="faint">1</span></button>
          <button className="btn" style={{ flex: 1, borderColor: 'var(--green)', color: 'var(--green)' }} onClick={() => rate(true)}>Knew it <span className="faint">2</span></button>
        </div>
      ) : (
        <div className="row">
          <button className="btn primary" style={{ flex: 1 }} onClick={() => setFlipped(true)}>Show answer <span style={{ opacity: .7 }}>Space</span></button>
          <button className="btn" onClick={() => speak(card.front)} aria-label="Read the card aloud"><Icon name="speaker" /></button>
        </div>
      )}
    </div>
  );
}
