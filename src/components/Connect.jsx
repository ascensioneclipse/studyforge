import { useState } from 'react';
import { startOpenRouterConnect } from '../core/openrouter.js';

// The one-click way to give StudyForge an AI model.
export default function ConnectButton({ className = 'btn primary', children = 'Connect a free AI in one click' }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className={className} disabled={busy} onClick={() => { setBusy(true); startOpenRouterConnect(); }}>
      {busy ? <><span className="spinner" /> Opening OpenRouter…</> : children}
    </button>
  );
}
