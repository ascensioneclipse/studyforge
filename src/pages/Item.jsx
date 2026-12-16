import { useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, TOOL_INFO } from '../api.js';
import { useApp, useLoad } from '../ctx.js';
import Icon, { Glyph } from '../components/Icon.jsx';
import Quiz from '../tools/Quiz.jsx';
import Flashcards from '../tools/Flashcards.jsx';
import Summary from '../tools/Summary.jsx';
import MindMap from '../tools/MindMap.jsx';
import Podcast from '../tools/Podcast.jsx';
import Video from '../tools/Video.jsx';
import PaperTool from '../tools/PaperTool.jsx';
import Oral from '../tools/Oral.jsx';
import { stopSpeaking } from '../speech.js';
import { useEffect } from 'react';
import { useDialog } from '../components/Dialog.jsx';
import Loading, { Making } from '../components/Loading.jsx';

const VIEW = { quiz: Quiz, flashcards: Flashcards, summary: Summary, mindmap: MindMap, podcast: Podcast, video: Video, paper: PaperTool, oral: Oral };
const WAIT = { video: 'Writing the scenes and drawing diagrams', podcast: 'Writing the conversation', paper: 'Setting the paper and marking scheme', mindmap: 'Mapping the chapter', quiz: 'Writing questions', flashcards: 'Making cards', summary: 'Writing revision notes', oral: 'Preparing viva questions' };

export default function Item() {
  const { id } = useParams();
  const nav = useNavigate();
  const { notify } = useApp();
  const dialog = useDialog();
  const { data, error, reload, setData } = useLoad(`/items/${id}`, { poll: d => d.item.status === 'pending' });
  useEffect(() => () => stopSpeaking(), [id]);

  const save = useCallback(async progress => {
    const d = await api.put(`/items/${id}/progress`, { progress });
    setData(prev => prev && { ...prev, item: { ...prev.item, progress: d.progress } });
    return d.progress;
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <Loading />;
  const it = data.item;
  const View = VIEW[it.tool];

  async function regenerate() {
    if (!(await dialog.confirm({ title: 'Make a fresh version?', body: 'Your progress on this one is cleared.', confirm: 'Make again' }))) return;
    await api.post(`/items/${it.id}/regenerate`); reload();
  }
  async function remove() {
    if (!(await dialog.confirm({ title: `Delete "${it.title}"?`, confirm: 'Delete', danger: true }))) return;
    await api.del(`/items/${it.id}`); notify('Deleted'); nav(it.source_id ? `/sources/${it.source_id}` : '/library');
  }

  return (
    <>
      <div className="page-head">
        <div className="row" style={{ gap: 14, flexWrap: 'nowrap' }}>
          <Glyph tool={it.tool} />
          <div>
            <div className="faint">{TOOL_INFO[it.tool].name}{data.step && <> · <Link to={`/exams/${data.step.exam_id}`}>Back to the plan</Link></>}{it.source_id && !data.step && <> · <Link to={`/sources/${it.source_id}`}>From your notes</Link></>}</div>
            <h1 style={{ margin: 0 }}>{it.title}</h1>
          </div>
        </div>
        <div className="row">
          {it.status !== 'pending' && <button className="btn ghost small" onClick={regenerate}><Icon name="refresh" />Make again</button>}
          <button className="btn ghost small danger" onClick={remove}><Icon name="trash" />Delete</button>
        </div>
      </div>
      {it.status === 'pending' && (
        <Making title={WAIT[it.tool] || `Making your ${TOOL_INFO[it.tool].name.toLowerCase()}`} />
      )}
      {it.status === 'error' && <div className="error">{it.error} <button className="btn small" style={{ marginLeft: 10 }} onClick={async () => { await api.post(`/items/${it.id}/regenerate`); reload(); }}>Try again</button></div>}
      {it.status === 'ready' && <View key={it.status} item={it} data={it.data} progress={it.progress} save={save} setItem={p => setData(prev => ({ ...prev, item: { ...prev.item, progress: p } }))} />}
    </>
  );
}
