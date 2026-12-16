// The app's "backend", running inside the browser tab. Pages call it like an API;
// every record is read from and written to this browser's IndexedDB.
import * as db from './db.js';
import { today, addDays, markActive, streak } from './db.js';
import { aiConfig, aiSettings, resetAiCache, chat, chatJSON, chatStream, readImages, isLocal, AI_DEFAULTS } from './llm.js';
import { imageToDataUrl, imagesText, pdfText, pdfPages, youtubeText, youtubeId, audioText, chapterText } from './ingest.js';
import { TOOLS, generateTool, gradePaper, gradeOral, planSteps, vivaTurn } from './tools.js';
import { chunk, select } from './retrieve.js';
import { SYLLABUS, LEVELS } from './syllabus.js';
import { buildTimetable, estimatedBoardDate, isBoardClass, daysBetween } from './timetable.js';

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = msg => { throw new HttpError(400, msg); };
const notFound = () => { throw new HttpError(404, 'Not found'); };
const byId = (store, id) => db.get(store, Number(id));
const desc = (a, b) => b.id - a.id;

// ---------- Background jobs (run while the tab is open) ----------
const queue = [];
let running = 0;
function enqueue(job) { queue.push(job); pump(); }
function pump() {
  while (running < 2 && queue.length) {
    const job = queue.shift();
    running++;
    job().catch(e => console.error('[job]', e)).finally(() => { running--; pump(); });
  }
}
// Each open tab keeps a heartbeat. Work belongs to the tab that started it; if that tab is gone
// (closed or reloaded), the next tab picks the work up again instead of losing it.
const TAB = Math.random().toString(36).slice(2);
const beat = () => { try { localStorage.setItem(`sf_tab_${TAB}`, String(Date.now())); } catch {} };
beat();
setInterval(beat, 4000);
window.addEventListener('pagehide', () => { try { localStorage.removeItem(`sf_tab_${TAB}`); } catch {} });
function tabAlive(id) {
  if (!id) return false;
  if (id === TAB) return true;
  const t = Number(localStorage.getItem(`sf_tab_${id}`));
  return t && Date.now() - t < 15000;
}
let recovered = false;
async function recover() {
  if (recovered) return;
  recovered = true;
  for (const k of Object.keys(localStorage)) if (k.startsWith('sf_tab_') && !tabAlive(k.slice(7))) localStorage.removeItem(k);
  const lost = 'The page was closed while this was being read. Add it again.';
  for (const s of await db.all('sources')) {
    if (s.status !== 'processing' || tabAlive(s.owner)) continue;
    if (s.kind === 'youtube') await resumeSource(s, () => youtubeText(s.meta.url));
    else if (s.kind === 'chapter') await resumeSource(s, () => chapterText(s.meta));
    else await db.put('sources', { ...s, status: 'error', error: lost });
  }
  for (const i of await db.all('items')) if (i.status === 'pending' && !tabAlive(i.owner)) { await db.put('items', { ...i, owner: TAB }); runItem(i.id); }
  for (const e of await db.all('exams')) if (e.status === 'pending' && !tabAlive(e.owner)) { await db.put('exams', { ...e, owner: TAB }); enqueue(() => buildPlan(e.id)); }
  for (const p of await db.all('papers')) if (p.status === 'pending' && !tabAlive(p.owner)) await db.put('papers', { ...p, status: 'error', error: 'The page was closed while this paper was being read. Add it again.' });
}
async function resumeSource(s, fn) {
  await db.put('sources', { ...s, owner: TAB });
  runSource(s.id, fn);
}

const profile = async () => db.getSetting('profile', { name: 'Student', prefs: { language: 'English', level: 'CBSE', cls: '12' } });
const prefsOf = async () => (await profile()).prefs || {};

// ---------- Sources ----------
const sourceRow = s => ({ id: s.id, title: s.title, kind: s.kind, status: s.status, error: s.error, meta: s.meta || {}, created_at: s.created_at, chars: (s.text || '').length });
async function newSource(title, kind, meta = {}, fn) {
  const id = await db.add('sources', { title, kind, status: 'processing', meta, text: '', owner: TAB });
  runSource(id, fn);
  return id;
}
function runSource(id, fn) {
  enqueue(async () => {
    try {
      const out = await fn();
      const text = typeof out === 'string' ? out : out.text;
      if (!text || !text.trim()) throw new Error('No readable text was found.');
      await db.update('sources', id, { text: text.trim(), status: 'ready', error: null, ...(out.title ? { title: out.title } : {}) });
    } catch (e) {
      await db.update('sources', id, { status: 'error', error: e.message });
    }
  });
}
function waitForSource(id, timeoutMs = 10 * 60 * 1000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = async () => {
      const s = await byId('sources', id);
      if (!s) return reject(new Error('The notes were deleted.'));
      if (s.status === 'ready') return resolve(s);
      if (s.status === 'error') return reject(new Error(`The notes could not be read: ${s.error}`));
      if (Date.now() - start > timeoutMs) return reject(new Error('Reading the notes took too long.'));
      setTimeout(tick, 1000);
    };
    tick();
  });
}
const isImage = f => /^image\//.test(f.type);
const isAudio = f => /^(audio|video)\//.test(f.type) || /\.(mp3|m4a|wav|webm|ogg|mp4|aac|flac)$/i.test(f.name);
const isPdf = f => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);

// ---------- Items (study tools) ----------
const itemRow = (it, full = false) => {
  const { data, ...rest } = it;
  return { ...rest, progress: it.progress || {}, ...(full ? { data } : {}) };
};
async function startItem(sourceId, tool, focus, options = {}, title) {
  const s = await byId('sources', sourceId);
  if (!s) bad('Choose one of your notes.');
  if (!TOOLS[tool]) bad('Unknown tool.');
  const id = await db.add('items', { source_id: s.id, tool, title: (title || focus || s.title.split(' · ')[0]).slice(0, 120), focus: focus || null, status: 'pending', owner: TAB, options, progress: {}, updated_at: new Date().toISOString() });
  runItem(id);
  return id;
}
function runItem(id) {
  enqueue(async () => {
    const it = await byId('items', id);
    if (!it) return;
    try {
      const s = await waitForSource(it.source_id);
      const data = await generateTool(it.tool, { text: s.text, title: s.title, focus: it.focus, prefs: await prefsOf(), options: it.options || {} });
      await db.update('items', id, { status: 'ready', error: null, data, title: it.keepTitle ? it.title : (data.title || it.title).slice(0, 120), updated_at: new Date().toISOString() });
    } catch (e) {
      await db.update('items', id, { status: 'error', error: e.message });
    }
  });
}
async function completeSteps(itemId) {
  for (const s of await db.all('steps')) if (s.item_id === itemId && !s.done_at) await db.put('steps', { ...s, done_at: new Date().toISOString() });
}
async function saveProgress(it, patch) {
  const progress = { ...(it.progress || {}), ...patch };
  await db.put('items', { ...it, progress, updated_at: new Date().toISOString() });
  if (progress.completed) await completeSteps(it.id);
  await markActive();
  return progress;
}

// ---------- Exam plans ----------
async function examSteps(examId) { return (await db.all('steps')).filter(s => s.exam_id === examId); }
const byDayOrd = (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.ord - b.ord);
async function spread(steps, from, testDate) {
  const lastDay = testDate > from ? addDays(testDate, -1) : from;
  const days = [];
  for (let d = from; d <= lastDay; d = addDays(d, 1)) days.push(d);
  for (let i = 0; i < steps.length; i++) {
    let di = Math.floor((i * days.length) / steps.length);
    if (i === steps.length - 1) di = days.length - 1;
    await db.put('steps', { ...steps[i], day: days[di], ord: i });
  }
}
// Missed a day? Everything not done moves forward and is spread over the days left.
async function reshuffle(exam) {
  const steps = await examSteps(exam.id);
  if (!steps.some(s => !s.done_at && s.day < today())) return;
  await spread(steps.filter(s => !s.done_at).sort(byDayOrd), today(), exam.test_date);
}
async function examSummary(e) {
  const steps = await examSteps(e.id);
  return { ...e, total: steps.length, done: steps.filter(s => s.done_at).length };
}
async function buildPlan(examId) {
  const e = await byId('exams', examId);
  try {
    const ready = [];
    for (const id of e.source_ids) ready.push(await waitForSource(id));
    const chapters = ready.map(s => ({ id: s.id, title: s.title, outline: (s.text.match(/^#{1,3} .+$/gm) || []).slice(0, 25).map(h => h.replace(/^#+ /, '')).join('; ') || s.text.slice(0, 600).replace(/\s+/g, ' ') }));
    const days = Math.max(1, Math.round((new Date(e.test_date) - new Date(today())) / 86400000));
    const steps = await planSteps({ title: e.title, level: e.level, chapters, days, prefs: await prefsOf() });
    const valid = new Set(ready.map(s => s.id));
    for (const s of await examSteps(examId)) await db.del('steps', s.id);
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      await db.add('steps', { exam_id: examId, day: today(), ord: i, tool: s.tool, topic: s.topic || '', title: s.title.slice(0, 120), minutes: 20, source_id: valid.has(Number(s.source_id)) ? Number(s.source_id) : ready[0].id, item_id: null, done_at: null });
    }
    await spread((await examSteps(examId)).sort((a, b) => a.ord - b.ord), today(), e.test_date);
    await db.update('exams', examId, { status: 'ready', error: null });
  } catch (err) {
    await db.update('exams', examId, { status: 'error', error: err.message });
  }
}

// ---------- Chat ----------
async function contextFor(question, sourceIds) {
  let rows = (await db.all('sources')).filter(s => s.status === 'ready');
  if (sourceIds?.length) rows = rows.filter(r => sourceIds.includes(r.id));
  const chunks = rows.flatMap(r => chunk(r.text).map(t => ({ text: t, title: r.title, id: r.id })));
  if (!chunks.length) return { text: '', used: [] };
  const picked = sourceIds?.length && chunks.reduce((a, c) => a + c.text.length, 0) < 24000 ? chunks : select(chunks, question, 12000);
  const used = [...new Map(picked.map(c => [c.id, { id: c.id, title: c.title }])).values()];
  return { text: picked.map(c => `[From "${c.title}"]\n${c.text}`).join('\n\n---\n\n'), used };
}
const chatMessages = async chatId => (await db.all('messages')).filter(m => m.chat_id === chatId).sort((a, b) => a.id - b.id);

// ---------- Past papers ----------
const scrub = s => String(s || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[removed]').replace(/(?:\+91[\s-]?)?\b\d{10}\b/g, '[removed]');
const PAPER_READ = `This is a school test paper. Extract ONLY the questions, exactly as printed, with their marks and options.
Leave out every student name, roll number, signature, phone number, photo, handwriting and teacher remark.`;

// ---------- Routes ----------
const routes = [];
const on = (method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });

on('GET', '/me', async () => {
  const p = await profile();
  return { user: { id: 1, name: p.name, prefs: p.prefs || {} } };
});
on('PUT', '/me', async (_, b) => {
  const p = await profile();
  const next = { name: b.name || p.name, prefs: { ...(p.prefs || {}), ...(b.prefs || {}) } };
  await db.setSetting('profile', next);
  return { user: { id: 1, ...next } };
});

on('GET', '/config', async () => {
  const c = await aiConfig();
  // Connected only once the student has chosen a provider: a key, or a model on this computer they set up.
  const saved = await db.getSetting('ai', null);
  const aiConfigured = !!saved && !!(saved.llm_api_key || isLocal(saved.llm_base_url || ''));
  return { syllabus: SYLLABUS, levels: LEVELS, tools: TOOLS, serverTTS: !!c.ttsModel, serverSTT: !!c.sttModel, model: c.model, aiConfigured };
});
on('GET', '/ai', async () => ({ values: await aiSettings(), defaults: AI_DEFAULTS }));
on('PUT', '/ai', async (_, b) => {
  const cur = await aiSettings();
  const next = { ...cur };
  for (const k of Object.keys(AI_DEFAULTS)) if (k in b) next[k] = String(b[k] ?? '').trim();
  await db.setSetting('ai', next);
  resetAiCache();
  return { ok: true };
});
on('POST', '/ai/test', async () => {
  const out = await chat([{ role: 'user', content: 'Reply with the single word: ready' }], { temperature: 0, maxTokens: 10 });
  return { ok: true, reply: out.trim().slice(0, 60) };
});

on('GET', '/sources', async () => ({ sources: (await db.all('sources')).sort(desc).map(sourceRow) }));
on('GET', '/sources/:id', async ({ id }) => {
  const s = await byId('sources', id);
  if (!s) notFound();
  const items = (await db.all('items')).filter(i => i.source_id === s.id).sort(desc).map(i => itemRow(i));
  return { source: { ...sourceRow(s), text: s.text }, items };
});
on('PATCH', '/sources/:id', async ({ id }, b) => { await db.update('sources', Number(id), { title: String(b.title).slice(0, 200) }); return { ok: true }; });
on('DELETE', '/sources/:id', async ({ id }) => {
  await db.del('sources', Number(id));
  for (const i of await db.all('items')) if (i.source_id === Number(id)) await db.put('items', { ...i, source_id: null });
  return { ok: true };
});
on('POST', '/sources/:id/retry', async ({ id }) => {
  const s = await byId('sources', id);
  if (!s) notFound();
  if (!['youtube', 'chapter'].includes(s.kind)) bad('Add these notes again to retry.');
  await db.del('sources', s.id);
  const nid = await newSource(s.title, s.kind, s.meta, () => (s.kind === 'youtube' ? youtubeText(s.meta.url) : chapterText(s.meta)));
  return { ids: [nid] };
});
on('POST', '/sources/upload', async (_, fd) => {
  const files = fd.getAll('files').filter(f => f && f.size);
  if (!files.length) bad('Choose at least one file.');
  const ids = [];
  const images = files.filter(isImage);
  if (images.length) {
    ids.push(await newSource(fd.get('title') || `Notes · ${images.length} photo${images.length > 1 ? 's' : ''}`, 'photos', { pages: images.length },
      async () => imagesText(await Promise.all(images.map(f => imageToDataUrl(f))))));
  }
  for (const f of files.filter(f => !isImage(f))) {
    const name = f.name.replace(/\.[^.]+$/, '');
    if (isPdf(f)) ids.push(await newSource(name, 'pdf', { file: f.name }, () => pdfText(f)));
    else if (isAudio(f)) ids.push(await newSource(name || 'Class recording', 'audio', { file: f.name }, () => audioText(f)));
    else if (/^text\//.test(f.type) || /\.(txt|md|markdown|csv)$/i.test(f.name)) ids.push(await newSource(name, 'text', { file: f.name }, () => f.text()));
  }
  if (!ids.length) bad('Use photos, PDFs, audio recordings or text files.');
  await markActive();
  return { ids };
});
on('POST', '/sources/link', async (_, b) => {
  const url = String(b.url || '').trim();
  if (!youtubeId(url)) bad('Paste a YouTube link, like https://youtu.be/…');
  return { ids: [await newSource('YouTube video', 'youtube', { url }, () => youtubeText(url))] };
});
on('POST', '/sources/text', async (_, b) => {
  if (!b.text || b.text.trim().length < 20) bad('Paste at least a few sentences.');
  return { ids: [await db.add('sources', { title: (b.title || b.text.slice(0, 50)).slice(0, 200), kind: 'text', status: 'ready', text: b.text, meta: {} })] };
});
on('POST', '/sources/chapter', async (_, b) => {
  if (!b.chapter) bad('Pick or type a chapter.');
  const meta = { cls: b.cls, subject: b.subject, chapter: b.chapter, level: (await prefsOf()).level };
  const title = `${b.chapter} · Class ${b.cls} ${b.subject}`;
  const existing = (await db.all('sources')).find(s => s.kind === 'chapter' && s.title === title && s.status !== 'error');
  if (existing) return { ids: [existing.id] };
  return { ids: [await newSource(title, 'chapter', meta, () => chapterText(meta))] };
});

on('GET', '/items', async (_, __, q) => {
  let items = await db.all('items');
  if (q.get('source_id')) items = items.filter(i => i.source_id === Number(q.get('source_id')));
  return { items: items.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || '')).map(i => itemRow(i)) };
});
on('GET', '/items/:id', async ({ id }) => {
  const it = await byId('items', id);
  if (!it) notFound();
  const step = (await db.all('steps')).find(s => s.item_id === it.id);
  return { item: itemRow(it, true), step: step && { id: step.id, exam_id: step.exam_id } };
});
on('POST', '/items', async (_, b) => {
  const id = await startItem(Number(b.source_id), b.tool, (b.focus || '').trim(), b.options);
  await markActive();
  return { id };
});
on('POST', '/items/:id/regenerate', async ({ id }) => {
  const it = await byId('items', id);
  if (!it) notFound();
  if (!it.source_id) bad('The notes this was made from were deleted.');
  await db.put('items', { ...it, status: 'pending', error: null, progress: {}, owner: TAB });
  runItem(it.id);
  return { ok: true };
});
on('DELETE', '/items/:id', async ({ id }) => { await db.del('items', Number(id)); return { ok: true }; });
on('PUT', '/items/:id/progress', async ({ id }, b) => {
  const it = await byId('items', id);
  if (!it) notFound();
  return { progress: await saveProgress(it, b.progress || {}) };
});
on('POST', '/items/:id/grade', async ({ id }, b) => {
  const it = await byId('items', id);
  if (!it || it.tool !== 'paper') notFound();
  const result = await gradePaper(it.data, b.answers || {}, await prefsOf());
  return { progress: await saveProgress(it, { answers: b.answers, result, completed: true, attempts: (it.progress?.attempts || 0) + 1 }) };
});
on('POST', '/items/:id/oral', async ({ id }, b) => {
  const it = await byId('items', id);
  if (!it || it.tool !== 'oral') notFound();
  const q = it.data.questions[b.index];
  if (!q) bad('No such question.');
  const g = await gradeOral(q.q, q.points || [], String(b.answer || '').slice(0, 4000), await prefsOf());
  const answers = { ...(it.progress?.answers || {}), [b.index]: { answer: b.answer, score: Math.max(0, Math.min(5, Number(g.score) || 0)), feedback: g.feedback, covered: g.covered || [] } };
  const done = Object.keys(answers).length >= it.data.questions.length;
  return { progress: await saveProgress(it, { answers, index: b.index + 1, fraction: Object.keys(answers).length / it.data.questions.length, ...(done ? { completed: true } : {}) }) };
});

on('GET', '/chats', async () => ({ chats: (await db.all('chats')).sort(desc) }));
on('POST', '/chats', async () => ({ id: await db.add('chats', { title: 'New chat' }) }));
on('GET', '/chats/:id', async ({ id }) => {
  const c = await byId('chats', id);
  if (!c) notFound();
  return { chat: c, messages: await chatMessages(c.id) };
});
on('DELETE', '/chats/:id', async ({ id }) => {
  for (const m of await chatMessages(Number(id))) await db.del('messages', m.id);
  await db.del('chats', Number(id));
  return { ok: true };
});
on('STREAM', '/chats/:id/messages', async ({ id }, b, _, send) => {
  const c = await byId('chats', id);
  if (!c) notFound();
  const content = String(b.content || '').trim();
  if (!content) bad('Type a question first.');
  const sourceIds = (b.source_ids || []).map(Number).filter(Boolean);
  for (const sid of sourceIds) { try { await waitForSource(sid, 5 * 60 * 1000); } catch {} }
  await db.add('messages', { chat_id: c.id, role: 'user', content, meta: { source_ids: sourceIds } });
  if (c.title === 'New chat') await db.update('chats', c.id, { title: content.slice(0, 60) });
  await markActive();
  const prefs = await prefsOf();
  const msgs = await chatMessages(c.id);
  const history = msgs.slice(-16).map(m => ({ role: m.role, content: m.content }));
  const attached = [...new Set(msgs.flatMap(m => m.meta?.source_ids || []))];
  const ctx = await contextFor(content + ' ' + history.slice(-3).map(h => h.content).join(' '), attached.length ? attached : null);
  const system = `You are a friendly, exact tutor for an Indian school student${prefs.cls ? ` in Class ${prefs.cls}` : ''}${prefs.level ? ` (${prefs.level})` : ''}.
Answer in the language the student writes in (English, Hindi, Hinglish, Tamil, Bengali, Urdu, Marathi, Telugu or any other); if unclear, use ${prefs.language || 'English'}. Keep science terms in English.
Teach step by step, check understanding with a quick question when useful, and write maths in LaTeX between $...$ or $$...$$.
${ctx.text ? `Use the student's own study material below when it is relevant, and say which source you used. If it does not cover the question, answer from general knowledge and say so.\n\n${ctx.text}` : 'The student has not added notes yet; answer from general knowledge.'}`;
  send('sources', ctx.used);
  const full = await chatStream([{ role: 'system', content: system }, ...history], t => send('token', t));
  const mid = await db.add('messages', { chat_id: c.id, role: 'assistant', content: full, meta: { sources: ctx.used } });
  send('done', { id: mid });
});
on('POST', '/chats/:id/make', async ({ id }, b) => {
  const c = await byId('chats', id);
  if (!c) notFound();
  let msgs = await chatMessages(c.id);
  if (b.message_id) msgs = msgs.filter(m => m.id <= b.message_id).slice(-2);
  if (!msgs.length) bad('Ask something first.');
  const attached = [...new Set((await chatMessages(c.id)).flatMap(m => m.meta?.source_ids || []))];
  let text = msgs.map(m => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`).join('\n\n');
  for (const sid of attached) { const s = await byId('sources', sid); if (s?.text) text += '\n\n' + s.text; }
  const sid = await db.add('sources', { title: `Chat: ${c.title}`.slice(0, 200), kind: 'chat', status: 'ready', text, meta: { chat_id: c.id } });
  return { id: await startItem(sid, b.tool, '') };
});

on('GET', '/exams', async () => {
  const exams = (await db.all('exams')).sort((a, b) => a.test_date.localeCompare(b.test_date));
  for (const e of exams) await reshuffle(e);
  return { exams: await Promise.all(exams.map(examSummary)) };
});
on('POST', '/exams', async (_, b) => {
  if (!b.title || !/^\d{4}-\d{2}-\d{2}$/.test(b.test_date || '')) bad('Give the test a name and a date.');
  if (b.test_date < today()) bad('Pick a test date from today onwards.');
  const ids = [];
  for (const id of (b.source_ids || []).map(Number)) if (await byId('sources', id)) ids.push(id);
  if (!ids.length) bad('Add at least one chapter or set of notes to study from.');
  const id = await db.add('exams', { title: b.title.slice(0, 120), test_date: b.test_date, level: b.level || (await prefsOf()).level || '', source_ids: ids, status: 'pending', owner: TAB });
  enqueue(() => buildPlan(id));
  await markActive();
  return { id };
});
on('GET', '/exams/:id', async ({ id }) => {
  const e = await byId('exams', id);
  if (!e) notFound();
  await reshuffle(e);
  const items = new Map((await db.all('items')).map(i => [i.id, i.status]));
  const steps = (await examSteps(e.id)).sort(byDayOrd).map(s => ({ ...s, item_status: items.get(s.item_id) }));
  return { exam: await examSummary(e), steps };
});
on('POST', '/exams/:id/retry', async ({ id }) => {
  const e = await byId('exams', id);
  if (!e) notFound();
  await db.update('exams', e.id, { status: 'pending', error: null, owner: TAB });
  enqueue(() => buildPlan(e.id));
  return { ok: true };
});
on('PATCH', '/exams/:id', async ({ id }, b) => {
  const e = await db.update('exams', Number(id), { ...(b.title ? { title: b.title } : {}), ...(b.test_date ? { test_date: b.test_date } : {}) });
  if (b.test_date) await spread((await examSteps(e.id)).filter(s => !s.done_at).sort(byDayOrd), today(), b.test_date);
  return { ok: true };
});
on('DELETE', '/exams/:id', async ({ id }) => {
  for (const s of await examSteps(Number(id))) await db.del('steps', s.id);
  await db.del('exams', Number(id));
  return { ok: true };
});
on('POST', '/steps/:id/open', async ({ id }) => {
  const s = await byId('steps', id);
  if (!s) notFound();
  if (s.item_id && (await byId('items', s.item_id))) return { id: s.item_id };
  const itemId = await startItem(s.source_id, s.tool, s.tool === 'paper' ? '' : s.topic, s.tool === 'paper' ? { marks: 40 } : {}, s.title);
  await db.update('items', itemId, { keepTitle: true });
  await db.put('steps', { ...s, item_id: itemId });
  return { id: itemId };
});
on('POST', '/steps/:id/done', async ({ id }, b) => {
  const s = await byId('steps', id);
  if (!s) notFound();
  await db.put('steps', { ...s, done_at: b.undo ? null : new Date().toISOString() });
  await markActive();
  return { ok: true };
});

on('GET', '/home', async () => {
  const exams = (await db.all('exams')).filter(e => e.test_date >= today()).sort((a, b) => a.test_date.localeCompare(b.test_date));
  for (const e of exams) await reshuffle(e);
  const examById = new Map(exams.map(e => [e.id, e]));
  const todaySteps = (await db.all('steps')).filter(s => s.day === today() && examById.has(s.exam_id))
    .map(s => ({ ...s, exam_title: examById.get(s.exam_id).title }))
    .sort((a, b) => examById.get(a.exam_id).test_date.localeCompare(examById.get(b.exam_id).test_date) || a.ord - b.ord);
  const inProgress = (await db.all('items')).filter(i => i.status !== 'error' && !i.progress?.completed)
    .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || '')).slice(0, 6).map(i => itemRow(i));
  const sources = (await db.all('sources')).sort(desc).slice(0, 6).map(sourceRow);
  const active = new Set(await db.keys('activity'));
  const week = [];
  for (let i = 6; i >= 0; i--) { const d = addDays(today(), -i); week.push({ day: d, active: active.has(d) }); }
  const summaries = await Promise.all(exams.map(examSummary));
  const tt = await db.getSetting('timetable', null);
  const todaySlots = tt ? tt.slots.filter(x => x.day === today()) : [];
  return { today: today(), streak: await streak(), week, exam: summaries[0] || null, exams: summaries, todaySteps, inProgress, sources, board: await boardInfo(), todaySlots, hasTimetable: !!tt };
});

// ---------- Board exams and timetable ----------
async function boardInfo() {
  const prefs = await prefsOf();
  const saved = await db.getSetting('board', {});
  const papers = (saved.papers || []).filter(x => x.date).sort((a, b) => a.date.localeCompare(b.date));
  const relevant = isBoardClass(prefs.cls) || !!saved.date || papers.length;
  if (!relevant) return null;
  const date = papers[0]?.date || saved.date || estimatedBoardDate(prefs.level, today());
  const next = papers.find(x => x.date >= today());
  return {
    cls: prefs.cls, level: prefs.level || 'CBSE', date, estimated: !papers.length && !saved.date,
    days: daysBetween(today(), date), papers, next: next ? { ...next, days: daysBetween(today(), next.date) } : null,
    hidden: !!saved.hidden,
  };
}
on('GET', '/boards', async () => {
  const prefs = await prefsOf();
  return { board: await boardInfo(), subjects: SYLLABUS[prefs.cls] ? Object.keys(SYLLABUS[prefs.cls]) : [], cls: prefs.cls || '', timetable: await db.getSetting('timetable', null) };
});
on('PUT', '/boards', async (_, b) => {
  const cur = await db.getSetting('board', {});
  const next = { ...cur };
  if ('date' in b) next.date = b.date || '';
  if ('hidden' in b) next.hidden = !!b.hidden;
  if (Array.isArray(b.papers)) next.papers = b.papers.map(x => ({ subject: String(x.subject || '').slice(0, 80), date: String(x.date || '').slice(0, 10) })).filter(x => x.subject || x.date).slice(0, 20);
  await db.setSetting('board', next);
  return { board: await boardInfo() };
});
on('POST', '/timetable', async (_, b) => {
  const prefs = await prefsOf();
  const syl = SYLLABUS[prefs.cls] || {};
  const subjects = (b.subjects || []).map(x => ({ name: String(x.name).slice(0, 60), weak: !!x.weak, chapters: Array.isArray(x.chapters) ? x.chapters.map(String) : syl[x.name] || [] })).filter(x => x.name);
  if (!subjects.length) bad('Pick at least one subject.');
  const days = Math.min(Math.max(Math.round(Number(b.days) || 0), 1), 365);
  const opts = { start: b.start || today(), days, weekdayHours: Number(b.weekdayHours) || 0, weekendHours: Number(b.weekendHours) || 0, startTime: b.startTime || '17:00', slotMin: Math.min(Math.max(Number(b.slotMin) || 45, 20), 120), breakMin: Math.min(Math.max(Number(b.breakMin) ?? 10, 0), 30), restDay: Number(b.restDay ?? -1) };
  const slots = buildTimetable({ ...opts, subjects });
  if (!slots.length) bad('There is no study time in that plan. Add some hours per day.');
  const tt = { created_at: new Date().toISOString(), opts, subjects: subjects.map(({ name, weak }) => ({ name, weak })), slots };
  await db.setSetting('timetable', tt);
  return { timetable: tt };
});
on('PATCH', '/timetable/slots/:id', async ({ id }, b) => {
  const tt = await db.getSetting('timetable', null);
  if (!tt) notFound();
  const slot = tt.slots.find(x => x.id === id);
  if (!slot) notFound();
  slot.done = !!b.done;
  await db.setSetting('timetable', tt);
  if (slot.done) await markActive();
  return { timetable: tt };
});
on('DELETE', '/timetable', async () => { await db.setSetting('timetable', null); return { ok: true }; });

on('GET', '/papers', async (_, __, q) => {
  let papers = await db.all('papers');
  for (const [k, f] of [['cls', 'class'], ['board', 'board'], ['subject', 'subject']]) if (q.get(k)) papers = papers.filter(p => p[f] === q.get(k));
  if (q.get('q')) { const t = q.get('q').toLowerCase(); papers = papers.filter(p => `${p.title} ${p.school}`.toLowerCase().includes(t)); }
  const ready = (await db.all('papers')).filter(p => p.status === 'ready');
  return { papers: papers.sort(desc).map(({ data, ...p }) => ({ ...p, mine: true })), stats: { papers: ready.length, schools: new Set(ready.map(p => p.school).filter(Boolean)).size } };
});
on('GET', '/papers/:id', async ({ id }) => {
  const p = await byId('papers', id);
  if (!p) notFound();
  return { paper: { ...p, mine: true } };
});
on('DELETE', '/papers/:id', async ({ id }) => { await db.del('papers', Number(id)); return { ok: true }; });
on('POST', '/papers', async (_, fd) => {
  const files = fd.getAll('files').filter(f => f && f.size);
  const g = k => String(fd.get(k) || '').trim();
  if (!files.length) bad('Add photos or a PDF of the test.');
  if (!g('subject') || !g('cls')) bad('Pick the class and subject.');
  const id = await db.add('papers', { title: (g('title') || `${g('kind') || 'Test'} · ${g('subject')}`).slice(0, 120), board: g('board') || 'CBSE', class: g('cls'), subject: g('subject'), school: g('school').slice(0, 120), year: g('year').slice(0, 10), kind: g('kind') || 'Unit test', status: 'pending', owner: TAB });
  enqueue(async () => {
    try {
      // Only the questions are kept. The photos are read once and never saved.
      let text = '';
      const shots = [];
      for (const f of files) {
        if (isImage(f)) shots.push(await imageToDataUrl(f));
        else if (isPdf(f)) { const p = await pdfPages(f); if (p.text.length > 80) text += '\n' + p.text; else shots.push(...(await p.images())); }
      }
      if (shots.length) text += '\n' + (await imagesText(shots, PAPER_READ));
      const data = await chatJSON(`You turn the text of a test paper into structured questions. ${PAPER_READ}
For each question also write the expected answer and a short marking scheme a board examiner would use.`,
        `Paper text:\n"""\n${text.slice(0, 40000)}\n"""
JSON: {"duration_min": number or null, "sections": [{"name": string, "instructions": string, "questions": [{"q": string, "marks": number, "type": "mcq" | "written", "options": [strings, only for mcq], "answer": string, "scheme": string}]}]}`, { temperature: 0 });
      data.sections = (data.sections || []).filter(s => s.questions?.length);
      data.sections.forEach(s => s.questions.forEach(q => { q.q = scrub(q.q); q.marks = Number(q.marks) || 1; }));
      if (!data.sections.length) throw new Error('No questions could be read. Try clearer, well-lit photos.');
      await db.update('papers', id, { status: 'ready', error: null, data });
    } catch (e) {
      await db.update('papers', id, { status: 'error', error: e.message });
    }
  });
  await markActive();
  return { id };
});
on('POST', '/papers/import', async (_, b) => {
  const list = Array.isArray(b.papers) ? b.papers : [];
  let n = 0;
  for (const p of list) {
    if (!p?.data?.sections?.length) continue;
    const { id, ...rest } = p;
    await db.add('papers', { ...rest, status: 'ready', error: null });
    n++;
  }
  if (!n) bad('That file has no past papers in it.');
  return { imported: n };
});
on('POST', '/papers/:id/practice', async ({ id }) => {
  const p = await byId('papers', id);
  if (!p || p.status !== 'ready') notFound();
  const data = { ...p.data, title: p.title };
  const sid = await db.add('sources', { title: `Past paper: ${p.title}`, kind: 'paper', status: 'ready', meta: { paper_id: p.id },
    text: data.sections.flatMap(s => s.questions.map(q => `${q.q}\nAnswer: ${q.answer || ''}`)).join('\n\n') });
  return { id: await db.add('items', { source_id: sid, tool: 'paper', title: p.title, status: 'ready', data, progress: {}, updated_at: new Date().toISOString() }) };
});

// ---------- Live viva ----------
on('POST', '/viva', async (_, b) => {
  const src = await byId('sources', b.source_id);
  if (!src || src.status !== 'ready') bad('Those notes are not ready yet.');
  const history = (b.history || []).slice(0, 20).map(h => ({ q: String(h.q || '').slice(0, 600), a: String(h.a || '').slice(0, 3000) }));
  const total = Math.min(Math.max(Number(b.total) || 6, 2), 15);
  const turn = await vivaTurn({ text: src.text, title: src.title, prefs: await prefsOf(), history, total });
  if (history.length) await markActive();
  if (!turn.question && history.length < total) bad('The AI did not ask a question. Try again.');
  return turn;
});
on('POST', '/vivas', async (_, b) => {
  const list = await db.getSetting('vivas', []);
  list.unshift({ at: new Date().toISOString(), source_id: b.source_id, title: String(b.title || '').slice(0, 160), score: b.score, out_of: b.out_of });
  await db.setSetting('vivas', list.slice(0, 50));
  return { ok: true };
});
on('GET', '/vivas', async () => ({ vivas: await db.getSetting('vivas', []) }));

on('GET', '/backup', async () => db.exportAll());
on('POST', '/backup', async (_, b) => { await db.importAll(b); resetAiCache(); return { ok: true }; });
on('DELETE', '/everything', async () => { await db.wipe(); resetAiCache(); return { ok: true }; });

// ---------- Dispatcher ----------
export async function handle(method, url, body, send) {
  await recover();
  const u = new URL(url, 'http://local');
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = u.pathname.match(r.re);
    if (m) return r.fn(m.groups || {}, body || {}, u.searchParams, send);
  }
  throw new HttpError(404, `No such action: ${method} ${u.pathname}`);
}
