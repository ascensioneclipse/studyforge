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
      <div className="making-bar"><span /></div>
      <b>{stage}…</b>
      <div className="faint">{secs}s · {hint || 'You can leave this page. It keeps going while StudyForge is open.'}</div>
    </div>
  );
}
