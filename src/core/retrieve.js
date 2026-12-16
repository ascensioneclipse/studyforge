// Small keyword retriever: picks the parts of a long source that match a topic or question.
const STOP = new Set('the a an of to in and or is are was were be for on with as by at from that this it its what how why which who when where do does did can i you we they he she me my your about explain tell give'.split(' '));
const words = s => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(w => w.length > 1 && !STOP.has(w));

export function chunk(text, size = 1500) {
  const paras = text.split(/\n{2,}/);
  const out = [];
  let cur = '';
  for (const p of paras) {
    if ((cur + '\n\n' + p).length > size && cur) { out.push(cur); cur = ''; }
    if (p.length > size) {
      for (let i = 0; i < p.length; i += size) out.push(p.slice(i, i + size));
    } else cur = cur ? cur + '\n\n' + p : p;
  }
  if (cur) out.push(cur);
  return out;
}

export function select(chunks, query, budget) {
  const q = new Set(words(query));
  const df = new Map();
  const toks = chunks.map(c => { const w = words(c.text); new Set(w).forEach(t => df.set(t, (df.get(t) || 0) + 1)); return w; });
  const scored = chunks.map((c, i) => {
    let s = 0;
    for (const t of toks[i]) if (q.has(t)) s += Math.log(1 + chunks.length / (df.get(t) || 1));
    return { c, i, s: s / Math.sqrt(toks[i].length + 20) };
  }).sort((a, b) => b.s - a.s);
  const picked = [];
  let used = 0;
  for (const x of scored) {
    if (x.s <= 0 && picked.length) break;
    if (used + x.c.text.length > budget) continue;
    picked.push(x); used += x.c.text.length;
  }
  return picked.sort((a, b) => a.i - b.i).map(x => x.c);
}

// Fits a source into the model's context: everything if short, else the parts that match the focus.
export function fitText(text, focus, budget = 40000) {
  if (text.length <= budget) return text;
  if (!focus) return text.slice(0, budget);
  return select(chunk(text).map(t => ({ text: t })), focus, budget).map(c => c.text).join('\n\n…\n\n');
}
