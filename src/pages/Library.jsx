import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLoad } from '../ctx.js';
import Icon from '../components/Icon.jsx';
import AddSource from '../components/AddSource.jsx';
import { SourceList, ItemList } from '../components/Lists.jsx';

export default function Library() {
  const nav = useNavigate();
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState('notes');
  const sources = useLoad('/sources', { poll: d => d.sources.some(s => s.status === 'processing') });
  const items = useLoad('/items', { poll: d => d.items.some(i => i.status === 'pending') });
  return (
    <>
      <div className="page-head">
        <h1>My notes</h1>
        <button className="btn primary" onClick={() => setAdding(true)}><Icon name="upload" />Add notes</button>
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'notes'} onClick={() => setTab('notes')}>Notes</button>
        <button role="tab" aria-selected={tab === 'made'} onClick={() => setTab('made')}>Everything I made</button>
      </div>
      {tab === 'notes' && (sources.data ? (sources.data.sources.length
        ? <div className="sheet" style={{ padding: '4px 18px' }}><SourceList sources={sources.data.sources} /></div>
        : <div className="empty"><h3>No notes yet</h3><p>Add photos, PDFs, recordings, YouTube links or an NCERT chapter.</p><button className="btn primary" onClick={() => setAdding(true)}>Add notes</button></div>)
        : <div className="waiting"><span className="spinner" /></div>)}
      {tab === 'made' && (items.data ? (items.data.items.length
        ? <div className="sheet" style={{ padding: '4px 18px' }}><ItemList items={items.data.items} /></div>
        : <div className="empty"><h3>Nothing made yet</h3><p>Open a note and pick a study tool.</p></div>)
        : <div className="waiting"><span className="spinner" /></div>)}
      {adding && <AddSource onClose={() => setAdding(false)} onAdded={ids => { setAdding(false); ids.length === 1 ? nav(`/sources/${ids[0]}`) : sources.reload(); }} />}
    </>
  );
}
