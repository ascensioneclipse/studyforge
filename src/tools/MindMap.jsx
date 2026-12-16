import { useMemo, useState, useEffect } from 'react';
import Icon from '../components/Icon.jsx';

const NODE_H = 34, GAP_Y = 12, COL_W = 250, PAD = 24;
const width = label => Math.min(220, 24 + label.length * 7.4);
function wrap(label) {
  return label.length > 28 ? label.slice(0, 27) + '…' : label;
}

// Lays the tree out left to right; branches can be folded away.
function layout(root, collapsed) {
  const nodes = [], edges = [];
  let y = PAD;
  const walk = (n, depth, path) => {
    const kids = collapsed.has(path) ? [] : n.children || [];
    const label = wrap(n.label || '');
    let cy;
    if (!kids.length) { cy = y + NODE_H / 2; y += NODE_H + GAP_Y; }
    else {
      const ys = kids.map((k, i) => walk(k, depth + 1, `${path}.${i}`));
      cy = (ys[0] + ys[ys.length - 1]) / 2;
      ys.forEach((ky, i) => edges.push({ x1: PAD + depth * COL_W + width(label), y1: cy, x2: PAD + (depth + 1) * COL_W, y2: ky, key: `${path}.${i}` }));
    }
    nodes.push({ x: PAD + depth * COL_W, y: cy, label, full: n.label, depth, path, hasKids: !!(n.children || []).length, folded: collapsed.has(path) });
    return cy;
  };
  walk(root, 0, '0');
  const maxDepth = Math.max(...nodes.map(n => n.depth));
  return { nodes, edges, w: PAD * 2 + maxDepth * COL_W + 230, h: y + PAD };
}

export default function MindMap({ data, progress, save }) {
  const [collapsed, setCollapsed] = useState(new Set());
  const { nodes, edges, w, h } = useMemo(() => layout(data.root, collapsed), [data, collapsed]);
  useEffect(() => { if (!progress.completed) save({ completed: true, fraction: 1 }); }, []);
  const toggle = p => setCollapsed(s => { const n = new Set(s); n.has(p) ? n.delete(p) : n.add(p); return n; });
  const foldAll = () => setCollapsed(new Set(nodes.filter(n => n.depth === 1 && n.hasKids).map(n => n.path)));

  function download() {
    const svg = document.querySelector('.mindmap svg').outerHTML;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    a.download = `${data.title || 'mind-map'}.svg`;
    a.click();
  }
  return (
    <div className="stack">
      <div className="row">
        <button className="btn small" onClick={() => setCollapsed(new Set())}>Open every branch</button>
        <button className="btn small" onClick={foldAll}>Fold to main branches</button>
        <button className="btn small" onClick={download}><Icon name="upload" />Save as image</button>
        <span className="faint">Click a box to fold or open its branch.</span>
      </div>
      <div className="mindmap">
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Mind map of ${data.root.label}`}>
          {edges.map(e => <path key={e.key} className="mm-edge" pathLength="1" d={`M${e.x1},${e.y1} C${e.x1 + 40},${e.y1} ${e.x2 - 40},${e.y2} ${e.x2},${e.y2}`} />)}
          {nodes.map(n => (
            <g key={n.path} style={{ animationDelay: `${n.depth * 120}ms` }} className={`mm-node ${n.depth === 0 ? 'root' : n.depth === 1 ? 'l1' : ''} ${n.folded ? 'collapsed' : ''}`} transform={`translate(${n.x},${n.y - NODE_H / 2})`}
              onClick={() => n.hasKids && toggle(n.path)} tabIndex={n.hasKids ? 0 : -1} onKeyDown={e => e.key === 'Enter' && n.hasKids && toggle(n.path)}>
              <title>{n.full}</title>
              <rect width={width(n.label)} height={NODE_H} rx={n.depth === 0 ? 17 : 8} />
              <text x={12} y={NODE_H / 2 + 5}>{n.label}{n.folded ? ' +' : ''}</text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
