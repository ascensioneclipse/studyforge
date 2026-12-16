import { useEffect, useState } from 'react';
import { useDelayed } from '../ctx.js';

export default function Loading({ label = 'Loading…' }) {
  const show = useDelayed(300);
  if (!show) return <div style={{ minHeight: 80 }} aria-busy="true" />;
  return <div className="waiting" role="status"><span className="spinner" /> {label}</div>;
}

// Shown while an AI tool is being made: what is happening, and for how long.
export function Making({ title, hint }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => { const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t); }, []);
  const stage = secs < 4 ? 'Reading your notes' : secs < 25 ? title : secs < 60 ? 'Checking it over' : 'Still going. Bigger tools and local models can take a couple of minutes';
  return (
    <div className="making" role="status">
      <svg className="making-pen" viewBox="0 0 220 56" aria-hidden="true">
        <path className="rule" d="M6 44H214" />
        <path className="ink" pathLength="1" d="M10 36c10-22 18-22 20-4s8 14 14-6 12-16 16 2 6 16 14-2 14-12 18 4 8 12 16-6 10-14 18 0 6 12 14-4 12-10 18 2 8 8 16-4" />
      </svg>
      <b>{stage}…</b>
      <div className="making-lines" aria-hidden="true"><i /><i /><i /></div>
      <div className="faint" style={{ marginTop: 10 }}>{secs}s · {hint || 'You can leave this page. It keeps going while StudyForge is open.'}</div>
    </div>
  );
}
