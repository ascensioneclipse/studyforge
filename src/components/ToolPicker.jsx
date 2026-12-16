import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, TOOL_INFO, TOOL_ORDER } from '../api.js';
import { Glyph } from './Icon.jsx';

export default function ToolPicker({ sourceId, disabled }) {
  const nav = useNavigate();
  const [focus, setFocus] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  async function make(tool) {
    setBusy(tool); setError('');
    try {
      const d = await api.post('/items', { source_id: sourceId, tool, focus });
      nav(`/items/${d.id}`);
    } catch (e) { setError(e.message); setBusy(''); }
  }
  return (
    <div className="stack">
      <label className="field">Which part? <small>Leave empty for the whole thing, or name a topic, like “Gauss's law” or “pages 3–5”.</small>
        <input className="input" value={focus} onChange={e => setFocus(e.target.value)} placeholder="Whole chapter" />
      </label>
      <div className="tool-grid">
        {TOOL_ORDER.map(t => (
          <button key={t} className="tool-btn" onClick={() => make(t)} disabled={disabled || !!busy}>
            <Glyph tool={t} />
            <span><b>{TOOL_INFO[t].name}</b><small>{busy === t ? 'Starting…' : TOOL_INFO[t].blurb}</small></span>
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
