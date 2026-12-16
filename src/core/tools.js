// The eight study tools, plus grading for practice papers and oral tests.
import { chatJSON } from './llm.js';
import { fitText } from './retrieve.js';

export const TOOLS = {
  quiz: 'Quiz', flashcards: 'Flashcards', summary: 'Summary', mindmap: 'Mind map',
  podcast: 'Podcast', video: 'Video lesson', paper: 'Practice paper', oral: 'Oral test',
};

function baseSystem(prefs = {}) {
  const lang = prefs.language && prefs.language !== 'English'
    ? `Write all student-facing text in ${prefs.language}${prefs.language === 'Hinglish' ? ' (Hindi in Latin script mixed with English)' : ''}. Keep science and maths terms, units and formulas in English.`
    : 'Write in clear, simple English.';
  const who = [prefs.cls && `Class ${prefs.cls}`, prefs.level].filter(Boolean).join(', ');
  return `You are a patient, exact tutor for Indian school students${who ? ` (${who})` : ''}. ${lang}
Base everything on the study material given. Do not invent facts that contradict it. Write maths in LaTeX between $...$ (inline) or $$...$$ (display).`;
}

const SPECS = {
  quiz: (n = 10) => `Make a ${n}-question multiple-choice quiz that tests understanding, not just recall. Mix easy, medium and hard.
JSON: {"title": string, "questions": [{"q": string, "options": [4 strings], "answer": index 0-3, "explanation": string}]}`,
  flashcards: (n = 15) => `Make ${n} flashcards covering every key term, law, formula and fact. Front: a short prompt or question. Back: a crisp answer of at most 2 sentences.
JSON: {"title": string, "cards": [{"front": string, "back": string}]}`,
  summary: () => `Write revision notes: the most important ideas, definitions, formulas, and a "Common mistakes" and "Likely exam questions" section at the end. Use Markdown headings and bullet points.
JSON: {"title": string, "markdown": string}`,
  mindmap: () => `Make a mind map of the material: one central topic, 4–7 main branches, each with 2–5 sub-points, going at most 3 levels deep. Labels of at most 8 words.
JSON: {"title": string, "root": {"label": string, "children": [{"label": string, "children": [...]}]}}`,
  podcast: () => `Write a lively 6–9 minute two-host study podcast. Host A ("Asha") is the teacher, host B ("Kabir") is a curious student who asks the questions students actually have and makes a common mistake that Asha corrects. Cover every key idea, with everyday Indian examples. Speak formulas in words, not symbols. 24–40 turns.
JSON: {"title": string, "turns": [{"speaker": "A" | "B", "text": string}]}`,
  video: () => `Plan an animated video lesson of 7–11 scenes. Each scene has a short title, 2–4 on-screen bullet points (at most 10 words each), a narration of 2–4 spoken sentences (formulas in words), and where it helps, a simple diagram as inline SVG (viewBox "0 0 400 240", stroke-based shapes, <text> labels, colours from #18264A #2F55C9 #C8283E #1E8A4C, no scripts, no external images). Otherwise set "svg" to "".
JSON: {"title": string, "scenes": [{"title": string, "bullets": [string], "narration": string, "svg": string}]}`,
  paper: (marks = 40) => `Set a board-style practice paper for about ${marks} marks with sections like a real CBSE paper: Section A multiple choice (1 mark), Section B very short answer (2 marks), Section C short answer (3 marks), Section D long answer (5 marks), and a case-based question if it fits. Include a marking scheme for each question.
JSON: {"title": string, "duration_min": number, "sections": [{"name": string, "instructions": string, "questions": [{"q": string, "marks": number, "type": "mcq" | "written", "options": [strings, only for mcq], "answer": string (for mcq: the correct option text), "scheme": string (the points that earn marks)}]}]}`,
  oral: (n = 6) => `Set an oral test (viva) of ${n} questions a teacher would ask out loud, from simple to deeper "why" questions. For each, list the key points a full answer must include.
JSON: {"title": string, "questions": [{"q": string, "points": [string]}]}`,
};

export async function generateTool(tool, { text, title, focus, prefs, options = {} }) {
  if (!SPECS[tool]) throw new Error('Unknown tool');
  const material = fitText(text, focus || title);
  const spec = SPECS[tool](options.count || options.marks);
  const user = `${spec}
${focus ? `\nFocus only on this part: ${focus}\n` : ''}
Study material, titled "${title}":
"""
${material}
"""`;
  const data = await chatJSON(baseSystem(prefs), user, { temperature: tool === 'podcast' ? 0.8 : 0.4 });
  return validate(tool, data);
}

function validate(tool, d) {
  const need = (cond, msg) => { if (!cond) throw new Error(`The AI model returned an incomplete ${TOOLS[tool].toLowerCase()} (${msg}). Try again.`); };
  switch (tool) {
    case 'quiz':
      d.questions = (d.questions || []).filter(q => q.q && Array.isArray(q.options) && q.options.length >= 2);
      d.questions.forEach(q => { q.answer = Math.min(Math.max(Number(q.answer) || 0, 0), q.options.length - 1); });
      need(d.questions.length, 'no questions'); break;
    case 'flashcards': d.cards = (d.cards || []).filter(c => c.front && c.back); need(d.cards.length, 'no cards'); break;
    case 'summary': need(typeof d.markdown === 'string' && d.markdown.length > 20, 'no notes'); break;
    case 'mindmap': need(d.root?.label, 'no centre topic'); break;
    case 'podcast': d.turns = (d.turns || []).filter(t => t.text); need(d.turns.length, 'no script'); break;
    case 'video': d.scenes = (d.scenes || []).filter(s => s.title || s.narration); need(d.scenes.length, 'no scenes'); break;
    case 'paper': d.sections = (d.sections || []).filter(s => s.questions?.length); need(d.sections.length, 'no questions'); break;
    case 'oral': d.questions = (d.questions || []).filter(q => q.q); need(d.questions.length, 'no questions'); break;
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
      const ok = it.answer && q.answer && it.answer.trim().toLowerCase() === String(q.answer).trim().toLowerCase();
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
  const steps = (out.steps || []).filter(s => valid.includes(s.tool) && s.title);
  if (!steps.length) throw new Error('The AI model returned an empty plan. Try again.');
  if (steps[steps.length - 1].tool !== 'paper') steps.push({ source_id: chapters[0].id, tool: 'paper', topic: '', title: 'Full practice paper' });
  return steps;
}
