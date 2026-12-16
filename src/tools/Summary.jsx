import { useState } from 'react';
import Md from '../components/Md.jsx';
import Icon from '../components/Icon.jsx';
import { speak, stopSpeaking } from '../speech.js';

export default function Summary({ data, progress, save }) {
  const [reading, setReading] = useState(false);
  async function readAloud() {
    if (reading) { stopSpeaking(); setReading(false); return; }
    setReading(true);
    await speak(data.markdown);
    setReading(false);
  }
  return (
    <div className="reader">
      <div className="row" style={{ marginBottom: 16 }}>
        <button className="btn" onClick={readAloud}><Icon name={reading ? 'stop' : 'speaker'} />{reading ? 'Stop reading' : 'Read aloud'}</button>
        <button className="btn" onClick={() => window.print()}>Print</button>
      </div>
      <article className="sheet"><Md>{data.markdown}</Md></article>
      <div className="row" style={{ marginTop: 18 }}>
        {progress.completed ? <span className="badge">Marked as read</span>
          : <button className="btn primary" onClick={() => save({ completed: true, fraction: 1 })}><Icon name="check" />I've read it</button>}
      </div>
    </div>
  );
}
