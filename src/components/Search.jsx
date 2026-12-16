// Quick search (Ctrl+K or /): jump to any note, lesson, chat, plan, paper or page.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { all } from '../core/db.js';
import { TOOL_INFO } from '../api.js';
import Icon from './Icon.jsx';

const PAGES = [
  ['Home', '/', 'home'], ['Ask a question', '/ask', 'ask'], ['My notes', '/library', 'library'], ['Exam prep', '/exams', 'exam'],
  ['Past papers', '/papers', 'papers'], ['Boards countdown and timetable', '/boards', 'exam'], ['Settings', '/settings', 'settings'], ['Look and feel', '/settings#look', 'settings'],
];

async function buildIndex() {
  const [sources, items, chats, exams, papers] = await Promise.all(['sources', 'items', 'chats', 'exams', 'papers'].map(s => all(s).catch(() => [])));
  return [
    ...PAGES.map(([title, to, icon]) => ({ title, to, icon, kind: 'Page' })),
    ...items.map(i => ({ title: i.title, to: `/items/${i.id}`, icon: i.tool, kind: TOOL_INFO[i.tool]?.name || 'Lesson' })),
    ...sources.filter(s => s.kind !== 'chat' && s.kind !== 'paper').map(s => ({ title: s.title, to: `/sources/${s.id}`, icon: 'book', kind: 'Notes', text: s.text || '' })),
    ...chats.map(c => ({ title: c.title, to: `/ask/${c.id}`, icon: 'ask', kind: 'Chat' })),
    ...exams.map(e => ({ title: e.title, to: `/exams/${e.id}`, icon: 'exam', kind: 'Exam plan' })),
    ...papers.map(p => ({ title: p.title, to: `/papers/${p.id}`, icon: 'papers', kind: 'Past paper' })),
  ];
}

function snippet(text, q) {
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return '';
  return (i > 30 ? '…' : '') + text.slice(Math.max(0, i - 30), i + q.length + 50).replace(/[#*_$`>\n]+/g, ' ') + '…';
}

export default function Search({ open, onClose }) {
  const [q, setQ] = useState('');
  const [index, setIndex] = useState([]);
  const [sel, setSel] = useState(0);
  const input = useRef();
  const nav = useNavigate();
  useEffect(() => { if (open) { setQ(''); setSel(0); buildIndex().then(setIndex); setTimeout(() => input.current?.focus(), 0); } }, [open]);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return index.slice(0, 8);
    const words = t.split(/\s+/);
    const scored = [];
    for (const r of index) {
      const title = (r.title || '').toLowerCase();
      if (words.every(w => title.includes(w))) scored.push({ ...r, score: title.startsWith(t) ? 0 : 1 });
      else if (r.text && r.text.toLowerCase().includes(t)) scored.push({ ...r, score: 2, snip: snippet(r.text, t) });
    }
    return scored.sort((a, b) => a.score - b.score).slice(0, 12);
  }, [q, index]);
  if (!open) return null;
  const go = r => { onClose(); nav(r.to); };
  const key = e => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
    else if (e.key === 'Enter' && results[sel]) go(results[sel]);
  };
  return (
    <div className="modal-back search-back" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="modal search" role="dialog" aria-modal="true" aria-label="Search">
        <div className="search-input">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
          <input ref={input} value={q} onChange={e => { setQ(e.target.value); setSel(0); }} onKeyDown={key} placeholder="Search your notes, lessons, chats…" aria-label="Search" role="combobox" aria-expanded="true" aria-controls="search-results" />
          <kbd>Esc</kbd>
        </div>
        <ul id="search-results" role="listbox" className="search-results">
          {results.map((r, i) => (
            <li key={r.to + i} role="option" aria-selected={i === sel}>
              <button onMouseEnter={() => setSel(i)} onClick={() => go(r)}>
                <Icon name={r.icon} />
                <span className="search-main"><b>{r.title}</b>{r.snip && <small>{r.snip}</small>}</span>
                <span className="search-kind">{r.kind}</span>
              </button>
            </li>
          ))}
          {!results.length && <li className="search-empty">Nothing matches “{q}”. Try fewer words.</li>}
        </ul>
      </div>
    </div>
  );
}
