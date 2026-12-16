// The eight study tools, plus grading for practice papers and oral tests.
import { chatJSON, aiConfig } from './llm.js';
import { fitText } from './retrieve.js';

export const TOOLS = {
  quiz: 'Quiz', flashcards: 'Flashcards', summary: 'Summary', mindmap: 'Mind map',
  podcast: 'Podcast', video: 'Video lesson', paper: 'Practice paper', oral: 'Oral test',
};

function baseSystem(prefs = {}) {
  const lang = prefs.language && prefs.language !== 'English'
    ? `Write all student-facing text in ${prefs.language}${prefs.language === 'Hinglish' ? ' (Hindi in Latin script mixed with English)' : ''}. Keep science and maths terms, units, formulas and proper names in English.`
    : 'Write in clear, simple English.';
  const who = [prefs.cls && `Class ${prefs.cls}`, prefs.level].filter(Boolean).join(', ');
  return `You are a patient, exact tutor for Indian school students${who ? ` (${who})` : ''}. ${lang}
Base everything on the study material given. Do not invent facts that contradict it. Keep dates, names, places and figures exactly as in the material. Write maths in LaTeX between $...$ (inline) or $$...$$ (display).`;
}

const SPECS = {
  quiz: (n = 10) => `Make a ${n}-question multiple-choice quiz that tests understanding, not just recall. Mix easy, medium and hard.
JSON: {"title": string, "questions": [{"q": string, "options": [4 strings], "answer": index 0-3, "explanation": string}]}`,
  flashcards: (n = 15) => `Make ${n} flashcards covering every key term, law, formula, date, event and fact. Front: a short prompt or question. Back: a crisp answer of at most 2 sentences.
JSON: {"title": string, "cards": [{"front": string, "back": string}]}`,
  summary: () => `Write revision notes: the most important ideas, definitions, formulas or dates and events (a short timeline where it helps), and a "Common mistakes" and "Likely exam questions" section at the end. Use Markdown headings and bullet points.
JSON: {"title": string, "markdown": string}`,
  mindmap: () => `Make a mind map of the material: one central topic, 4–7 main branches, each with 2–5 sub-points, going at most 3 levels deep. Labels of at most 8 words.
JSON: {"title": string, "root": {"label": string, "children": [{"label": string, "children": [...]}]}}`,
  podcast: () => `Write a lively 6–9 minute two-host study podcast. Host A ("Asha") is the teacher, host B ("Kabir") is a curious student who asks the questions students actually have and makes a common mistake that Asha corrects. Cover every key idea, with everyday Indian examples. Speak formulas in words, not symbols. For history, tell it as a story with causes and consequences. 24–40 turns.
JSON: {"title": string, "turns": [{"speaker": "A" | "B", "text": string}]}`,
  video: () => `Plan an animated video lesson of 7–11 scenes. Each scene has a short title, 2–4 on-screen bullet points (at most 10 words each), a narration of 2–4 spoken sentences (formulas in words), and where it helps, a simple diagram as inline SVG (viewBox "0 0 400 240", stroke-based shapes, <text> labels, colours from #18264A #2F55C9 #C8283E #1E8A4C, no scripts, no external images). Otherwise set "svg" to "".
JSON: {"title": string, "scenes": [{"title": string, "bullets": [string], "narration": string, "svg": string}]}`,
  paper: (marks = 40) => `Set a board-style practice paper for about ${marks} marks with sections like a real CBSE paper: Section A multiple choice (1 mark), Section B very short answer (2 marks), Section C short answer (3 marks), Section D long answer (5 marks), and a case-based or source-based question if it fits. For Social Science, add a map-work question that names the places to mark. Include a marking scheme for each question.
JSON: {"title": string, "duration_min": number, "sections": [{"name": string, "instructions": string, "questions": [{"q": string, "marks": number, "type": "mcq" | "written", "options": [strings, only for mcq], "answer": string (for mcq: the correct option text), "scheme": string (the points that earn marks)}]}]}`,
  oral: (n = 6) => `Set an oral test (viva) of ${n} questions a teacher would ask out loud, from simple to deeper "why" questions. For each, list the key points a full answer must include.
JSON: {"title": string, "questions": [{"q": string, "points": [string]}]}`,
};

export async function generateTool(tool, { text, title, focus, prefs, options = {} }) {
  if (!SPECS[tool]) throw new Error('Unknown tool');
  const material = fitText(text, focus || title, (await aiConfig()).readChars);
  const spec = SPECS[tool](options.count || options.marks);
  const user = `${spec}
${focus ? `\nFocus only on this part: ${focus}\n` : ''}
Study material, titled "${title}":
"""
${material}
"""`;
  let data = await chatJSON(baseSystem(prefs), user, { temperature: tool === 'podcast' ? 0.8 : 0.4 });
  try { return validate(tool, data); } catch (e) {
    // One more go with a firmer reminder of the shape, at a lower temperature.
    data = await chatJSON(baseSystem(prefs), user + `\n\nFollow the JSON shape above exactly, with every field filled in.`, { temperature: 0.2 });
    return validate(tool, data);
  }
}

// Models name things differently ("question" vs "q", "correct" vs "answer"): accept the common variants.
const pick = (o, ...keys) => { for (const k of keys) if (o?.[k] != null && o[k] !== '') return o[k]; return undefined; };
const arr = (...vals) => vals.find(Array.isArray) || [];
const str = v => (v == null ? '' : typeof v === 'string' ? v : typeof v === 'object' ? (v.text || v.label || v.title || JSON.stringify(v)) : String(v));
function firstArray(d, ...keys) {
  const named = arr(...keys.map(k => d?.[k]));
  if (named.length) return named;
  if (Array.isArray(d)) return d;
  return Object.values(d || {}).find(v => Array.isArray(v) && v.length) || [];
}
function answerIndex(ans, options) {
  if (typeof ans === 'number') return ans >= 1 && ans === options.length ? ans - 1 : ans;
  const a = str(ans).trim();
  if (/^\d+$/.test(a)) return Number(a);
  const letter = a.match(/^\(?([A-Ha-h])[).:]?(\s|$)/);
  if (letter) return letter[1].toUpperCase().charCodeAt(0) - 65;
  const norm = x => str(x).toLowerCase().replace(/^\(?[a-h][).:]\s*/, '').replace(/\s+/g, ' ').trim();
  const i = options.findIndex(o => norm(o) === norm(a));
  return i >= 0 ? i : options.findIndex(o => norm(o).includes(norm(a)) || norm(a).includes(norm(o)));
}
function tree(n) {
  if (typeof n === 'string') return { label: n };
  const label = str(pick(n, 'label', 'name', 'title', 'topic', 'text', 'central'));
  const kids = arr(n?.children, n?.branches, n?.subtopics, n?.nodes, n?.points);
  return { label, children: kids.map(tree).filter(k => k.label) };
}

function validate(tool, d) {
  const need = (cond, msg) => { if (!cond) throw new Error(`The AI model returned an incomplete ${TOOLS[tool].toLowerCase()} (${msg}). Press “Make again”, or try a stronger model.`); };
  d = d && typeof d === 'object' ? d : {};
  const title = str(pick(d, 'title', 'name', 'topic'));
  switch (tool) {
    case 'quiz': {
      const questions = firstArray(d, 'questions', 'quiz', 'items').map(q => {
        const options = arr(q.options, q.choices, q.answers).map(str).filter(Boolean);
        const ai = answerIndex(pick(q, 'answer', 'correct', 'correct_answer', 'answer_index', 'correctIndex'), options);
        return { q: str(pick(q, 'q', 'question', 'prompt', 'text')), options, answer: Math.min(Math.max(ai, 0), Math.max(options.length - 1, 0)), explanation: str(pick(q, 'explanation', 'why', 'reason', 'solution')) };
      }).filter(q => q.q && q.options.length >= 2);
      need(questions.length, 'no questions');
      return { title, questions };
    }
    case 'flashcards': {
      const cards = firstArray(d, 'cards', 'flashcards').map(c => ({ front: str(pick(c, 'front', 'question', 'term', 'q', 'prompt')), back: str(pick(c, 'back', 'answer', 'definition', 'a')) })).filter(c => c.front && c.back);
      need(cards.length, 'no cards');
      return { title, cards };
    }
    case 'summary': {
      let md = pick(d, 'markdown', 'summary', 'notes', 'content', 'text');
      if (Array.isArray(md)) md = md.map(str).join('\n');
      md = str(md);
      need(md.length > 20, 'no notes');
      return { title, markdown: md };
    }
    case 'mindmap': {
      const root = tree(pick(d, 'root', 'mindmap', 'map', 'tree') || d);
      if (!root.label) root.label = title || 'Topic';
      need(root.children.length, 'no branches');
      return { title, root };
    }
    case 'podcast': {
      const turns = firstArray(d, 'turns', 'script', 'dialogue', 'conversation', 'lines').map(t => {
        const who = str(pick(t, 'speaker', 'host', 'name', 'role')).toLowerCase();
        return { speaker: /^b$|kabir|student|guest|host ?2|2/.test(who) ? 'B' : 'A', text: str(pick(t, 'text', 'line', 'content', 'dialogue')) };
      }).filter(t => t.text);
      need(turns.length, 'no script');
      return { title, turns };
    }
    case 'video': {
      const scenes = firstArray(d, 'scenes', 'slides').map(sc => ({ title: str(pick(sc, 'title', 'heading')), bullets: arr(sc.bullets, sc.points, sc.on_screen).map(str).filter(Boolean),
        narration: str(pick(sc, 'narration', 'voiceover', 'script', 'speech')), svg: str(pick(sc, 'svg', 'diagram') || '') })).filter(sc => sc.title || sc.narration);
      need(scenes.length, 'no scenes');
      return { title, scenes };
    }
    case 'paper': {
      let sections = firstArray(d, 'sections', 'parts');
      if (sections.length && !sections[0].questions && (sections[0].q || sections[0].question)) sections = [{ name: 'Questions', questions: sections }];
      sections = sections.map(sec => ({ name: str(pick(sec, 'name', 'title', 'section')) || 'Section', instructions: str(pick(sec, 'instructions', 'note') || ''),
        questions: arr(sec.questions, sec.items).map(q => {
          const options = arr(q.options, q.choices).map(str).filter(Boolean);
          let answer = str(pick(q, 'answer', 'correct', 'correct_answer', 'model_answer'));
          if (options.length && answer) { const i = answerIndex(pick(q, 'answer', 'correct', 'correct_answer'), options); if (i >= 0) answer = options[i]; }
          return { q: str(pick(q, 'q', 'question', 'text')), marks: Number(pick(q, 'marks', 'mark', 'points')) || 1, type: options.length >= 2 ? 'mcq' : 'written', options, answer, scheme: str(pick(q, 'scheme', 'marking_scheme', 'rubric') || answer) };
        }).filter(q => q.q) })).filter(sec => sec.questions.length);
      need(sections.length, 'no questions');
      return { title, duration_min: Number(pick(d, 'duration_min', 'duration', 'time')) || null, sections };
    }
    case 'oral': {
      const questions = firstArray(d, 'questions', 'viva').map(q => (typeof q === 'string' ? { q, points: [] } : { q: str(pick(q, 'q', 'question', 'text')), points: arr(q.points, q.key_points, q.expected).map(str) })).filter(q => q.q);
      need(questions.length, 'no questions');
      return { title, questions };
    }
  }
  return d;
}

export async function gradePaper(paper, answers, prefs) {
  const items = [];
  paper.sections.forEach((s, si) => s.questions.forEach((q, qi) => {
    const key = `${si}.${qi}`;
    items.push({ key, q: q.q, marks: q.marks, type: q.type, scheme: q.scheme || q.answer || '', answer: answers[key] || '' });
  }));
  const results = {};
  const written = [];
  for (const it of items) {
    if (it.type === 'mcq') {
      const q = paper.sections[+it.key.split('.')[0]].questions[+it.key.split('.')[1]];
      const norm = x => String(x || '').toLowerCase().replace(/\s+/g, ' ').trim();
      const ok = !!it.answer && norm(it.answer) === norm(q.answer);
      results[it.key] = { awarded: ok ? it.marks : 0, feedback: ok ? 'Correct.' : `The answer is: ${q.answer}` };
    } else if (!it.answer.trim()) {
      results[it.key] = { awarded: 0, feedback: 'Not answered.' };
    } else written.push(it);
  }
  for (let i = 0; i < written.length; i += 12) {
    const batch = written.slice(i, i + 12);
    const out = await chatJSON(baseSystem(prefs) + '\nYou are a strict but fair board examiner. Award marks only for points the student actually wrote, following the marking scheme. Partial marks in steps of 0.5.',
      `Mark these answers.
JSON: {"results": [{"key": string, "awarded": number, "feedback": string (one or two sentences: what earned marks, what was missing)}]}

${JSON.stringify(batch.map(b => ({ key: b.key, question: b.q, max_marks: b.marks, marking_scheme: b.scheme, student_answer: b.answer })))}`, { temperature: 0 });
    for (const r of out.results || []) {
      const it = batch.find(b => b.key === r.key);
      if (it) results[r.key] = { awarded: Math.max(0, Math.min(it.marks, Number(r.awarded) || 0)), feedback: r.feedback || '' };
    }
    for (const b of batch) if (!results[b.key]) results[b.key] = { awarded: 0, feedback: 'Could not be marked. Try submitting again.' };
  }
  const total = Object.values(results).reduce((a, r) => a + r.awarded, 0);
  const max = items.reduce((a, it) => a + (Number(it.marks) || 0), 0);
  return { results, total, max };
}

export async function gradeOral(question, points, answer, prefs) {
  return chatJSON(baseSystem(prefs) + '\nYou are a kind viva examiner.',
    `Question: ${question}
Key points a full answer needs: ${JSON.stringify(points)}
The student said: "${answer}"
Score out of 5 and give spoken-style feedback of at most 3 sentences: what they got right, what was missing, and the one thing to remember.
JSON: {"score": number 0-5, "feedback": string, "covered": [the key points they covered]}`, { temperature: 0 });
}

// Builds the ordered list of ~20-minute steps for an exam plan.
export async function planSteps({ title, level, chapters, days, prefs }) {
  const out = await chatJSON(baseSystem(prefs) + '\nYou plan revision like a great coach: learn, then test, then review weak spots, spaced out over time.',
    `A student has a test "${title}"${level ? ` (${level})` : ''} in ${days} day(s). Plan the study steps from today until the day before the test.
Material (id: title — outline):
${chapters.map(c => `- ${c.id}: ${c.title} — ${c.outline}`).join('\n')}

Rules:
- Each step takes about 20 minutes and uses one tool: "video", "summary", "flashcards", "quiz", "podcast", "mindmap", "oral" or "paper".
- Aim for about ${Math.min(Math.max(days * 2, 4), 40)} steps in total. For each chapter: understand it first (video, summary, podcast or mindmap), then practise (flashcards, quiz), then review it again later (quiz or oral).
- "topic" is the specific part of the chapter the step covers (one short phrase).
- The very last step must be a "paper": a full board-style practice paper on everything.
JSON: {"steps": [{"source_id": number, "tool": string, "topic": string, "title": string (short, e.g. "Coulomb's law: quiz")}]}`, { temperature: 0.3 });
  const valid = Object.keys(TOOLS);
  const alias = { flashcard: 'flashcards', cards: 'flashcards', notes: 'summary', 'mind map': 'mindmap', viva: 'oral', 'oral test': 'oral', test: 'quiz', 'practice paper': 'paper', lesson: 'video', 'video lesson': 'video' };
  const steps = firstArray(out, 'steps', 'plan').map(s => {
    const tool = String(s.tool || '').toLowerCase().trim();
    return { ...s, tool: valid.includes(tool) ? tool : alias[tool], title: str(pick(s, 'title', 'name', 'topic')) };
  }).filter(s => s.tool && s.title);
  if (!steps.length) throw new Error('The AI model returned an empty plan. Try again.');
  if (steps[steps.length - 1].tool !== 'paper') steps.push({ source_id: chapters[0].id, tool: 'paper', topic: '', title: 'Full practice paper' });
  return steps;
}

// Live viva: one examiner turn. history is [{q, a}] so far; returns what to say next.
export async function vivaTurn({ text, title, prefs, history, total }) {
  const material = fitText(text, title, Math.min((await aiConfig()).readChars, 24000));
  const asked = history.length;
  const last = history[asked - 1];
  const finishing = asked >= total;
  const transcript = history.map((h, i) => `Q${i + 1}: ${h.q}\nStudent: ${h.a || '(no answer)'}`).join('\n');
  const task = !asked
    ? `Greet the student in one short sentence and ask the first question: a simple, open question about a central idea.`
    : `React to the student's last answer like a kind, honest examiner: at most 2 short spoken sentences saying what was right and correcting what was wrong or missing. Score that answer from 0 to 5.
${finishing
    ? 'This was the last question. Then give a closing remark of 2 sentences: overall how they did and the one topic to revise. Set "question" to "".'
    : `Then ask question ${asked + 1} of ${total}. Adapt: if the last answer was weak, ask an easier follow-up on the same idea; if it was strong, go deeper (a "why" or "what if" question) or move to another part of the chapter. Do not repeat a question.`}`;
  const out = await chatJSON(baseSystem(prefs) + `
You are conducting a spoken viva (oral exam). Everything you write is read aloud, so: no Markdown, no LaTeX, no lists, say formulas and symbols in words, keep questions short (one sentence) and answerable in under a minute.`,
    `Material, titled "${title}":
"""
${material}
"""

${transcript ? `The viva so far:\n${transcript}\n\n` : ''}${task}
JSON: {"feedback": string ("" for the first turn), "score": number 0-5 or null for the first turn, "question": string, "closing": string ("" unless this is the end)}`, { temperature: 0.5 });
  const score = out.score == null || out.score === '' ? null : Math.max(0, Math.min(5, Math.round(Number(out.score)) || 0));
  return {
    feedback: str(pick(out, 'feedback', 'reaction', 'comment')),
    score: asked ? score ?? 0 : null,
    question: finishing ? '' : str(pick(out, 'question', 'next_question', 'q')),
    closing: finishing ? str(pick(out, 'closing', 'summary', 'final')) : '',
  };
}
