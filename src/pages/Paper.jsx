import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useLoad } from '../ctx.js';
import Md from '../components/Md.jsx';
import Icon from '../components/Icon.jsx';
import { useDialog } from '../components/Dialog.jsx';
import Loading from '../components/Loading.jsx';

export default function Paper() {
  const { id } = useParams();
  const nav = useNavigate();
  const dialog = useDialog();
  const { data, error } = useLoad(`/papers/${id}`, { poll: d => d.paper.status === 'pending' });
  if (error) return <p className="error">{error}</p>;
  if (!data) return <Loading />;
  const p = data.paper;
  let n = 0;
  return (
    <div className="paper">
      <div className="page-head">
        <div>
          <h1>{p.title}</h1>
          <p className="muted" style={{ margin: 0 }}>Class {p.class} · {p.subject} · {p.board}{p.school ? ` · ${p.school}` : ''}{p.year ? ` · ${p.year}` : ''}</p>
        </div>
        <div className="row">
          {p.status === 'ready' && <button className="btn primary" onClick={async () => nav(`/items/${(await api.post(`/papers/${p.id}/practice`)).id}`)}>Practise this paper</button>}
          <button className="btn ghost small danger" onClick={async () => { if (await dialog.confirm({ title: 'Delete this paper?', confirm: 'Delete', danger: true })) { await api.del(`/papers/${p.id}`); nav('/papers'); } }}><Icon name="trash" />Delete</button>
        </div>
      </div>
      {p.status === 'pending' && <div className="waiting"><span className="spinner" /> Reading the questions…</div>}
      {p.status === 'error' && <p className="error">{p.error}</p>}
      {p.data?.sections?.map((s, si) => (
        <section key={si} className="sheet">
          <h2>{s.name}</h2>
          {s.instructions && <p className="muted">{s.instructions}</p>}
          {s.questions.map((q, qi) => {
            n++;
            return (
              <div key={qi} className="qrow">
                <div className="qhead"><span className="qnum">{n}.</span><div><Md>{q.q}</Md>{q.options?.length > 0 && <ol type="a">{q.options.map((o, k) => <li key={k}><Md inline>{o}</Md></li>)}</ol>}</div><span className="marks">[{q.marks}]</span></div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
