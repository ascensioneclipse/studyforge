import { useMemo } from 'react';
import { Marked } from 'marked';
import katex from 'katex';
import 'katex/dist/katex.min.css';

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const marked = new Marked({ breaks: true, gfm: true });
// AI output is untrusted: raw HTML in it is shown as text, never run.
marked.use({ renderer: { html: ({ text }) => esc(text) }, walkTokens: t => { if (t.type === 'link' && !/^https?:/i.test(t.href)) t.href = '#'; } });

export function renderMath(tex, display) {
  // Models sometimes escape twice, sending \\rightarrow (a line break, then the word) for \rightarrow.
  // A line break straight before a letter is almost never meant, so read it as one backslash.
  tex = tex.replace(/\\\\(?=[a-zA-Z])/g, '\\');
  try { return katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: false }); }
  catch { return esc(tex); }
}

export function mdToHtml(src = '') {
  const math = [];
  const stash = (tex, display) => { math.push(renderMath(tex, display)); return `\u0000M${math.length - 1}\u0000`; };
  let s = String(src)
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => stash(t, true))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, t) => stash(t, true))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, t) => stash(t, false))
    .replace(/(^|[^\\$])\$([^\s$](?:[^$\n]*?[^\s$])?)\$/g, (_, pre, t) => pre + stash(t, false));
  let html = marked.parse(s);
  html = html.replace(/\u0000M(\d+)\u0000/g, (_, i) => math[+i]);
  return html;
}

export default function Md({ children, inline = false, className = '' }) {
  const html = useMemo(() => {
    const h = mdToHtml(children);
    return inline ? h.replace(/^<p>([\s\S]*)<\/p>\s*$/, '$1') : h;
  }, [children, inline]);
  const Tag = inline ? 'span' : 'div';
  return <Tag className={`md ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

// Keeps only drawing elements from AI-written SVG.
const SVG_OK = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'defs', 'marker', 'title']);
export function cleanSvg(svg) {
  if (!svg || !/<svg[\s>]/i.test(svg)) return '';
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.nodeName !== 'svg') return '';
  const walk = el => {
    for (const child of [...el.children]) {
      if (!SVG_OK.has(child.nodeName.toLowerCase())) { child.remove(); continue; }
      for (const a of [...child.attributes]) {
        if (/^on/i.test(a.name) || /href$/i.test(a.name) || /javascript:|url\(\s*['"]?(?!#)/i.test(a.value)) child.removeAttribute(a.name);
      }
      walk(child);
    }
  };
  for (const a of [...root.attributes]) if (/^on/i.test(a.name)) root.removeAttribute(a.name);
  walk(root);
  if (!root.getAttribute('viewBox')) root.setAttribute('viewBox', '0 0 400 240');
  root.removeAttribute('width'); root.removeAttribute('height');
  return new XMLSerializer().serializeToString(root);
}
