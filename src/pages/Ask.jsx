import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, streamPost, TOOL_INFO } from '../api.js';
import { useApp, useLoad } from '../ctx.js';
import Md from '../components/Md.jsx';
import Icon from '../components/Icon.jsx';
import { speak, stopSpeaking, listen, canListen } from '../speech.js';
import { useDialog } from '../components/Dialog.jsx';

const STARTERS = ['Explain Coulomb\'s law like I\'m seeing it for the first time', 'Mujhe photosynthesis Hinglish mein samjhao', 'Why is the sky blue? Give me the physics', 'Quiz me on quadratic equations'];
const MAKE = ['video', 'podcast', 'quiz', 'flashcards', 'mindmap', 'summary'];

export default function Ask() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user, notify } = useApp();
  const dialog = useDialog();
  const chats = useLoad('/chats');
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attached, setAttached] = useState([]);
  const [live, setLive] = useState(false);
  const [speaking, setSpeaking] = useState(null);
  const scroller = useRef();
  const fileRef = useRef();
  const rec = useRef();
  const justCreated = useRef(null);

  useEffect(() => {
    if (justCreated.current && justCreated.current === id) { justCreated.current = null; return; }
    setError(''); setAttached([]);
    if (id) api.get(`/chats/${id}`).then(d => setMsgs(d.messages)).catch(e => setError(e.message));
    else setMsgs([]);
  }, [id]);
  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }); }, [msgs]);
  useEffect(() => () => stopSpeaking(), []);

  async function send(content = text) {
    content = content.trim();
    if (!content || busy) return;
    if (live) { setLive(false); await rec.current?.stop(); }
    setBusy(true); setError(''); setText('');
    let chatId = id;
    if (!chatId) { chatId = (await api.post('/chats')).id; justCreated.current = String(chatId); }
    const ids = attached.map(a => a.id);
    setAttached([]);
    setMsgs(m => [...m, { id: 'u' + Date.now(), role: 'user', content, meta: { attachments: attached } }, { id: 'pending', role: 'assistant', content: '', meta: {} }]);
    if (!id) nav(`/ask/${chatId}`, { replace: true });
    try {
      await streamPost(`/chats/${chatId}/messages`, { content, source_ids: ids }, {
        sources: s => setMsgs(m => m.map(x => (x.id === 'pending' ? { ...x, meta: { sources: s } } : x))),
        token: t => setMsgs(m => m.map(x => (x.id === 'pending' ? { ...x, content: x.content + t } : x))),
        done: d => setMsgs(m => m.map(x => (x.id === 'pending' ? { ...x, id: d.id } : x))),
      });
    } catch (e) {
      setError(e.message);
      setMsgs(m => m.filter(x => x.id !== 'pending'));
    }
    setBusy(false);
    chats.reload();
  }
  async function attach(files) {
    const fd = new FormData();
    [...files].forEach(f => fd.append('files', f));
    try {
      const d = await api.post('/sources/upload', fd);
      setAttached(a => [...a, ...d.ids.map((sid, i) => ({ id: sid, name: files.length === 1 ? files[0].name : `${files.length} files` }))]);
    } catch (e) { setError(e.message); }
  }
  async function attachLink() {
    const url = await dialog.prompt({ title: 'Add a YouTube video', label: 'Video link', placeholder: 'https://youtu.be/…', type: 'url', confirm: 'Add video' });
    if (!url) return;
    try { const d = await api.post('/sources/link', { url }); setAttached(a => [...a, { id: d.ids[0], name: 'YouTube video' }]); }
    catch (e) { setError(e.message); }
  }
  async function mic() {
    if (live) { setLive(false); await rec.current.stop(); return; }
    setLive(true);
    rec.current = listen(setText, user.prefs.language === 'Hindi' ? 'hi-IN' : 'en-IN');
  }
  async function readOut(m) {
    if (speaking === m.id) { stopSpeaking(); setSpeaking(null); return; }
    stopSpeaking(); setSpeaking(m.id);
    await speak(m.content);
    setSpeaking(s => (s === m.id ? null : s));
  }
  async function make(tool, messageId) {
    try {
      const d = await api.post(`/chats/${id}/make`, { tool, message_id: messageId });
      notify(`Making a ${TOOL_INFO[tool].name.toLowerCase()}…`);
      nav(`/items/${d.id}`);
    } catch (e) { setError(e.message); }
  }
  async function removeChat(cid) {
    if (!(await dialog.confirm({ title: 'Delete this chat?', confirm: 'Delete', danger: true }))) return;
    await api.del(`/chats/${cid}`); chats.reload();
    if (String(cid) === id) nav('/ask');
  }

  return (
    <div className="ask">
      <aside>
        <button className="btn primary" style={{ width: '100%', marginBottom: 12 }} onClick={() => nav('/ask')}><Icon name="plus" />New chat</button>
        <ul className="list">
          {chats.data?.chats.map(c => (
            <li key={c.id} className="row" style={{ flexWrap: 'nowrap', gap: 0 }}>
              <Link to={`/ask/${c.id}`} className={`list-link grow ${String(c.id) === id ? 'active' : ''}`} style={{ flex: 1, minWidth: 0 }}><span className="title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title}</span></Link>
              <button className="btn ghost small" onClick={() => removeChat(c.id)} aria-label={`Delete chat ${c.title}`}><Icon name="trash" /></button>
            </li>
          ))}
        </ul>
      </aside>
      <section className="thread">
        <div className="msgs" ref={scroller} aria-live="polite">
          {!msgs.length && (
            <div style={{ margin: 'auto 0', maxWidth: 620 }}>
              <h1>Ask anything</h1>
              <p className="muted">Ask in English, हिंदी, Hinglish, தமிழ், বাংলা, اردو, मराठी, తెలుగు or any language. Answers use your own notes when they cover the question. Attach a photo, PDF or YouTube link, or speak your question.</p>
              <div className="stack" style={{ gap: 8 }}>{STARTERS.map(s => <button key={s} className="tool-btn" onClick={() => send(s)}>{s}</button>)}</div>
            </div>
          )}
          {msgs.map(m => (
            <div key={m.id} className={`msg ${m.role}`}>
              {m.role === 'user' ? (
                <>{m.content}{m.meta?.attachments?.length > 0 && <div className="faint" style={{ color: 'inherit', opacity: .7 }}>📎 {m.meta.attachments.map(a => a.name).join(', ')}</div>}</>
              ) : (
                <>
                  {m.content ? <Md>{m.content}</Md> : <span className="spinner" />}
                  {m.meta?.sources?.length > 0 && <div className="faint">From your notes: {m.meta.sources.map((s, i) => <span key={s.id}>{i > 0 && ', '}<Link to={`/sources/${s.id}`}>{s.title}</Link></span>)}</div>}
                  {m.id !== 'pending' && m.content && (
                    <div className="tools">
                      <button className="chip" onClick={() => readOut(m)}><Icon name={speaking === m.id ? 'stop' : 'speaker'} />{speaking === m.id ? 'Stop' : 'Read aloud'}</button>
                      {MAKE.map(t => <button key={t} className="chip" onClick={() => make(t, m.id)}>Make a {TOOL_INFO[t].name.toLowerCase()}</button>)}
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
        {error && <p className="error" style={{ marginTop: 10 }}>{error}</p>}
        <div className="composer">
          {attached.length > 0 && <div className="attach">{attached.map(a => <span key={a.id} className="chip">📎 {a.name}<button className="btn ghost small" style={{ padding: 0 }} onClick={() => setAttached(x => x.filter(y => y.id !== a.id))} aria-label={`Remove ${a.name}`}><Icon name="x" /></button></span>)}</div>}
          <label className="sr" htmlFor="ask-box">Your question</label>
          <textarea id="ask-box" rows={2} value={text} onChange={e => setText(e.target.value)} placeholder={live ? 'Listening…' : 'Ask a question, or paste a YouTube link'}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <div className="row">
            <div className="row" style={{ gap: 4 }}>
              <button className="btn ghost small" onClick={() => fileRef.current.click()} aria-label="Attach photos or files"><Icon name="camera" /></button>
              <button className="btn ghost small" onClick={attachLink} aria-label="Attach a YouTube link"><Icon name="link" /></button>
              {canListen() && <button className={`btn ghost small ${live ? 'danger' : ''}`} onClick={mic} aria-label={live ? 'Stop listening' : 'Speak your question'}><Icon name={live ? 'stop' : 'mic'} /></button>}
              <input ref={fileRef} type="file" hidden multiple accept="image/*,application/pdf,audio/*,.txt,.md" onChange={e => { attach(e.target.files); e.target.value = ''; }} />
            </div>
            <button className="btn primary small" onClick={() => send()} disabled={busy || !text.trim()}><Icon name="send" />Send</button>
          </div>
        </div>
      </section>
    </div>
  );
}
