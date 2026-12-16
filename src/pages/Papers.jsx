import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useApp, useLoad } from '../ctx.js';
import Icon from '../components/Icon.jsx';
import { Status } from '../components/Lists.jsx';
import { useDialog } from '../components/Dialog.jsx';
import Loading from '../components/Loading.jsx';

const KINDS = ['Unit test', 'Half-yearly', 'Pre-board', 'Annual', 'Board paper', 'Sample paper', 'JEE Main', 'NEET-UG', 'Other'];
const BOARDS = ['CBSE', 'ICSE / ISC', 'State board', 'JEE Main', 'NEET-UG', 'College', 'Other'];

function AddPaper({ onDone, onCancel }) {
  const { user, config } = useApp();
  const [f, setF] = useState({ cls: user.prefs.cls || '12', board: user.prefs.level || 'CBSE', subject: '', kind: 'Unit test', school: '', year: String(new Date().getFullYear()), title: '' });
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const subjects = [...new Set(Object.values(config.syllabus).flatMap(s => Object.keys(s)))];
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => fd.append(k, v));
    files.forEach(x => fd.append('files', x));
    try { await api.post('/papers', fd); onDone(); } catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <form className="sheet stack" onSubmit={submit} style={{ maxWidth: 760 }}>
      <h2>Add a test you sat</h2>
      <p className="muted" style={{ margin: 0 }}>Only the questions are kept, with an answer and marking scheme for each. Names, roll numbers, signatures and your handwriting are left out, and the photos are never saved.</p>
      <div className="row">
        <label className="field" style={{ width: 90 }}>Class<input className="input" required value={f.cls} onChange={set('cls')} /></label>
        <label className="field" style={{ flex: 1, minWidth: 140 }}>Subject<input className="input" required list="subjects" value={f.subject} onChange={set('subject')} /></label>
        <datalist id="subjects">{subjects.map(s => <option key={s} value={s} />)}</datalist>
        <label className="field" style={{ flex: 1, minWidth: 140 }}>Board or exam<select className="input" value={f.board} onChange={set('board')}>{BOARDS.map(b => <option key={b}>{b}</option>)}</select></label>
      </div>
      <div className="row">
        <label className="field" style={{ flex: 1, minWidth: 140 }}>Kind of test<select className="input" value={f.kind} onChange={set('kind')}>{KINDS.map(k => <option key={k}>{k}</option>)}</select></label>
        <label className="field" style={{ flex: 2, minWidth: 180 }}>School <small>optional</small><input className="input" value={f.school} onChange={set('school')} /></label>
        <label className="field" style={{ width: 100 }}>Year<input className="input" value={f.year} onChange={set('year')} /></label>
      </div>
      <label className="field">Photos or PDF of the question paper
        <input className="input" type="file" multiple required accept="image/*,application/pdf" onChange={e => setFiles([...e.target.files])} />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="btn primary" disabled={busy || !files.length}>{busy ? 'Adding…' : 'Add paper'}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export default function Papers() {
  const nav = useNavigate();
  const { notify } = useApp();
  const dialog = useDialog();
  const [filter, setFilter] = useState({ cls: '', subject: '', q: '' });
  const [adding, setAdding] = useState(false);
  const importRef = useRef();
  const qs = new URLSearchParams(Object.entries(filter).filter(([, v]) => v)).toString();
  const { data, reload } = useLoad(`/papers${qs ? '?' + qs : ''}`, { poll: d => d.papers.some(p => p.status === 'pending') });

  async function exportPapers() {
    const list = await Promise.all((data?.papers || []).filter(p => p.status === 'ready').map(p => api.get(`/papers/${p.id}`).then(d => d.paper)));
    const clean = list.map(({ id, mine, ...p }) => p);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'studyforge-papers', papers: clean }, null, 1)], { type: 'application/json' }));
    a.download = 'past-papers.json';
    a.click();
  }
  async function importPapers(file) {
    try {
      const d = await api.post('/papers/import', JSON.parse(await file.text()));
      notify(`Added ${d.imported} paper${d.imported > 1 ? 's' : ''}`); reload();
    } catch (e) { dialog.alert({ title: 'Could not import', body: e.message.includes('JSON') ? 'That file is not a past-papers file.' : e.message }); }
  }
  async function practise(p) {
    const d = await api.post(`/papers/${p.id}/practice`);
    nav(`/items/${d.id}`);
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Past papers</h1>
          {data && <p className="muted" style={{ margin: 0 }}>{data.stats.papers} paper{data.stats.papers === 1 ? '' : 's'}{data.stats.schools ? ` from ${data.stats.schools} school${data.stats.schools === 1 ? '' : 's'}` : ''}, kept in this browser.</p>}
        </div>
        <div className="row">
          <button className="btn" onClick={() => importRef.current.click()}>Import papers</button>
          {data?.papers.length > 0 && <button className="btn" onClick={exportPapers}>Share my papers</button>}
          <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" />Add a paper</button>
          <input ref={importRef} type="file" hidden accept="application/json,.json" onChange={e => { e.target.files[0] && importPapers(e.target.files[0]); e.target.value = ''; }} />
        </div>
      </div>
      {adding && <AddPaper onDone={() => { setAdding(false); reload(); }} onCancel={() => setAdding(false)} />}
      <div className="row" style={{ margin: '18px 0' }}>
        <input className="input" style={{ maxWidth: 260 }} placeholder="Search by name or school" value={filter.q} onChange={e => setFilter({ ...filter, q: e.target.value })} aria-label="Search papers" />
        <input className="input" style={{ width: 100 }} placeholder="Class" value={filter.cls} onChange={e => setFilter({ ...filter, cls: e.target.value })} aria-label="Class" />
        <input className="input" style={{ width: 160 }} placeholder="Subject" value={filter.subject} onChange={e => setFilter({ ...filter, subject: e.target.value })} aria-label="Subject" />
      </div>
      {!data ? <Loading /> : data.papers.length ? (
        <ul className="list sheet" style={{ padding: '4px 18px' }}>
          {data.papers.map(p => (
            <li key={p.id} className="row" style={{ flexWrap: 'nowrap' }}>
              <Link className="list-link grow" style={{ flex: 1, minWidth: 0 }} to={`/papers/${p.id}`}>
                <span className="glyph"><Icon name="papers" /></span>
                <span className="grow"><div className="title">{p.title}</div><div className="faint">Class {p.class} · {p.subject} · {p.board}{p.school ? ` · ${p.school}` : ''}{p.year ? ` · ${p.year}` : ''}</div></span>
                <Status s={p.status} error={p.error} busyText="Reading…" />
              </Link>
              {p.status === 'ready' && <button className="btn small" onClick={() => practise(p)}>Practise</button>}
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <h3>Build your question bank</h3>
          <p>Add photos of tests you've sat: unit tests, pre-boards, board papers. Each becomes a practice paper that is marked for you. Swap papers with classmates using “Share my papers” and “Import papers”.</p>
          <button className="btn primary" onClick={() => setAdding(true)}>Add a paper</button>
        </div>
      )}
    </>
  );
}
