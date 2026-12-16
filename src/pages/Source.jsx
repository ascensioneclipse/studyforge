import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApp, useLoad } from '../ctx.js';
import Md from '../components/Md.jsx';
import ToolPicker from '../components/ToolPicker.jsx';
import { ItemList } from '../components/Lists.jsx';
import Icon from '../components/Icon.jsx';
import { useDialog } from '../components/Dialog.jsx';
import Loading from '../components/Loading.jsx';

export default function Source() {
  const { id } = useParams();
  const nav = useNavigate();
  const { notify } = useApp();
  const dialog = useDialog();
  const { data, error, reload } = useLoad(`/sources/${id}`, { poll: d => d.source.status === 'processing' || d.items.some(i => i.status === 'pending') });
  const [showText, setShowText] = useState(false);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <Loading />;
  const s = data.source;
  async function rename() {
    const title = await dialog.prompt({ title: 'Rename these notes', label: 'Name', value: s.title, confirm: 'Rename' });
    if (title) { await api.patch(`/sources/${s.id}`, { title }); reload(); }
  }
  async function remove() {
    if (!(await dialog.confirm({ title: `Delete "${s.title}"?`, body: 'Quizzes, flashcards and other things you made from it are kept.', confirm: 'Delete', danger: true }))) return;
    await api.del(`/sources/${s.id}`); notify('Notes deleted'); nav('/library');
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{s.title}</h1>
          <p className="faint" style={{ margin: 0 }}>{s.status === 'ready' ? `${Math.round(s.chars / 5).toLocaleString()} words` : ''}</p>
        </div>
        <div className="row">
          <button className="btn ghost small" onClick={rename}>Rename</button>
          <button className="btn ghost small danger" onClick={remove}><Icon name="trash" />Delete</button>
        </div>
      </div>
      {s.status === 'processing' && <p className="note waiting" style={{ padding: 14 }}><span className="spinner" /> Reading your notes. You can pick a tool now: it starts as soon as reading finishes.</p>}
      {s.status === 'error' && (
        <div className="error">
          {s.error}
          {(s.kind === 'youtube' || s.kind === 'chapter') && <button className="btn small" style={{ marginLeft: 12 }} onClick={async () => { await api.post(`/sources/${s.id}/retry`); reload(); }}>Try again</button>}
        </div>
      )}
      {s.status === 'ready' && (
        <Link to={`/viva/${s.id}`} className="viva-cta">
          <span className="orb idle small"><Icon name="mic" /></span>
          <span><b>Take a viva</b><small>An examiner asks you questions out loud. Just answer by talking.</small></span>
        </Link>
      )}
      {s.status !== 'error' && (
        <section className="sheet">
          <h2>Make something from it</h2>
          <ToolPicker sourceId={s.id} />
        </section>
      )}
      {data.items.length > 0 && (
        <section className="section"><h2>Made from these notes</h2><div className="sheet" style={{ padding: '4px 18px' }}><ItemList items={data.items} /></div></section>
      )}
      {s.status === 'ready' && (
        <section className="section">
          <button className="btn" onClick={() => setShowText(!showText)} aria-expanded={showText}>{showText ? 'Hide the text' : 'Read the text'}</button>
          {showText && <div className="sheet source-text reader" style={{ marginTop: 12 }}><Md>{s.text}</Md></div>}
        </section>
      )}
    </>
  );
}
