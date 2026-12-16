import { Link } from 'react-router-dom';
import { TOOL_INFO } from '../api.js';
import Icon, { Glyph } from './Icon.jsx';

const KIND = { photos: ['camera', 'Notebook photos'], pdf: ['papers', 'PDF'], youtube: ['video', 'YouTube'], audio: ['mic', 'Recording'], text: ['text', 'Text'], chapter: ['book', 'NCERT chapter'], chat: ['ask', 'From a chat'], paper: ['papers', 'Past paper'] };

export function SourceList({ sources }) {
  return (
    <ul className="list">
      {sources.map(s => (
        <li key={s.id}>
          <Link className="list-link" to={`/sources/${s.id}`}>
            <span className="glyph"><Icon name={KIND[s.kind]?.[0]} /></span>
            <span className="grow"><div className="title">{s.title}</div><div className="faint">{KIND[s.kind]?.[1]} · {new Date(s.created_at).toLocaleDateString('en-IN')}</div></span>
            <Status s={s.status} error={s.error} busyText="Reading…" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Status({ s, error, busyText = 'Making…' }) {
  if (s === 'error') return <span className="badge err" title={error}>Failed</span>;
  if (s === 'processing' || s === 'pending') return <span className="badge busy">{busyText}</span>;
  return null;
}

export function itemProgress(it) {
  const p = it.progress || {};
  if (p.completed) return 1;
  if (typeof p.fraction === 'number') return p.fraction;
  return 0;
}

export function ItemList({ items }) {
  return (
    <ul className="list">
      {items.map(it => (
        <li key={it.id}>
          <Link className="list-link" to={`/items/${it.id}`}>
            <Glyph tool={it.tool} />
            <span className="grow"><div className="title">{it.title}</div><div className="faint">{TOOL_INFO[it.tool]?.name}{it.progress?.completed ? ' · Done' : ''}</div></span>
            <Status s={it.status} error={it.error} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
