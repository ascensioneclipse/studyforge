import { useNavigate } from 'react-router-dom';
import { api, TOOL_INFO } from '../api.js';
import Icon, { Glyph } from './Icon.jsx';

export default function StepRow({ step, onChange, showExam }) {
  const nav = useNavigate();
  const done = !!step.done_at;
  async function open() {
    const d = await api.post(`/steps/${step.id}/open`);
    nav(`/items/${d.id}`);
  }
  async function toggle() {
    await api.post(`/steps/${step.id}/done`, { undo: done });
    onChange?.();
  }
  return (
    <li className={done ? 'done' : ''}>
      <button className={`check ${done ? 'on' : ''}`} onClick={toggle} aria-label={done ? `Mark "${step.title}" as not done` : `Mark "${step.title}" as done`}>
        {done && <Icon name="check" />}
      </button>
      <Glyph tool={step.tool} />
      <button onClick={open} style={{ all: 'unset', cursor: 'pointer', flex: 1, minWidth: 0 }}>
        <div className="title" style={{ fontWeight: 700 }}>{step.title}</div>
        <div className="faint">{TOOL_INFO[step.tool]?.name} · about {step.minutes || 20} min{showExam && step.exam_title ? ` · ${step.exam_title}` : ''}</div>
      </button>
      <button className="btn small" onClick={open}>{done ? 'Open' : 'Start'}</button>
    </li>
  );
}
