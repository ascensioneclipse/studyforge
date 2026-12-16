// Board exam dates and a day-by-day study timetable. Pure functions: no AI needed, so it is instant and reliable.
import { addDays } from './db.js';

// Usual start of the board exam season. Only a guess: students set the real dates from their date sheet.
const USUAL_START = { CBSE: '02-15', 'ICSE / ISC': '02-18', 'State board': '03-01' };
export function estimatedBoardDate(level, today) {
  const md = USUAL_START[level] || USUAL_START.CBSE;
  const year = Number(today.slice(0, 4));
  const thisYear = `${year}-${md}`;
  // After the season is over (mid-April), the next boards are next year.
  return today <= `${year}-04-15` ? thisYear : `${year + 1}-${md}`;
}
export const isBoardClass = cls => cls === '10' || cls === '12';
export const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);

const toMin = t => { const [h, m] = String(t || '17:00').split(':').map(Number); return h * 60 + (m || 0); };
const toTime = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Builds a timetable.
 * opts: { start (YYYY-MM-DD), days, weekdayHours, weekendHours, startTime ('17:00'), slotMin (45), breakMin (10),
 *         restDay (0-6 or -1), subjects: [{ name, chapters: [string], weak: bool }] }
 * Each chapter is learnt, revised about 3 days later and practised about a week later. The last days are for
 * full revision and mock papers. Subjects are mixed through each day.
 */
export function buildTimetable(opts) {
  const o = { weekdayHours: 3, weekendHours: 5, startTime: '17:00', slotMin: 45, breakMin: 10, restDay: -1, ...opts };
  const days = Math.max(1, Math.min(Number(o.days) || 14, 365));
  const subjects = o.subjects.filter(s => s.name).map(s => ({ ...s, chapters: s.chapters?.length ? s.chapters : [`${s.name}: revise the syllabus`] }));
  if (!subjects.length) return [];

  // How many sessions fit on each day.
  const dayList = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(o.start, i);
    const dow = new Date(day + 'T12:00:00').getDay();
    const hours = dow === o.restDay ? 0 : (dow === 0 || dow === 6) ? o.weekendHours : o.weekdayHours;
    dayList.push({ day, dow, n: Math.max(0, Math.floor((hours * 60 + o.breakMin) / (o.slotMin + o.breakMin))) });
  }
  const total = dayList.reduce((a, d) => a + d.n, 0);
  if (!total) return [];

  // The final stretch is for revision and mock papers.
  const finalDays = days >= 5 ? Math.max(1, Math.round(days * 0.15)) : 0;
  const finalStart = days - finalDays;
  const mainSlots = dayList.slice(0, finalStart).reduce((a, d) => a + d.n, 0) || total;

  // Decide how much each chapter gets, given the time.
  const chapterCount = subjects.reduce((a, s) => a + s.chapters.length, 0);
  let plan = 'full';                 // learn + revise + practise
  if (chapterCount * 3 > mainSlots) plan = 'two';     // learn + revise
  if (chapterCount * 2 > mainSlots) plan = 'one';     // one session each
  let perSlot = 1;                   // chapters squeezed into one session when time is very short
  if (chapterCount > mainSlots) perSlot = Math.ceil(chapterCount / mainSlots);

  // Learn queue, per subject in textbook order. Weak subjects come round more often.
  const queues = subjects.map(s => {
    const groups = [];
    for (let i = 0; i < s.chapters.length; i += perSlot) groups.push(s.chapters.slice(i, i + perSlot));
    return { name: s.name, weight: s.weak ? 1.6 : 1, groups, done: 0, credit: 0 };
  });
  const due = []; // follow-ups: { subject, chapters, kind, from }
  const slots = [];
  let last = '';
  let mock = 0;
  const learnt = [];
  let cycle = 0;

  const pickLearn = () => {
    const open = queues.filter(q => q.done < q.groups.length);
    if (!open.length) return null;
    // Weighted round robin: the subject furthest behind its share goes next, avoiding the one just studied.
    open.forEach(q => (q.credit += q.weight));
    const ranked = open.slice().sort((a, b) => (b.credit - a.credit) || ((a.done / a.groups.length) - (b.done / b.groups.length)));
    const q = ranked.find(x => x.name !== last) || ranked[0];
    q.credit -= open.reduce((a, x) => a + x.weight, 0);
    return { subject: q.name, chapters: q.groups[q.done++], kind: 'learn' };
  };

  dayList.forEach((d, di) => {
    const inFinal = di >= finalStart && finalDays > 0;
    let t = toMin(o.startTime);
    for (let k = 0; k < d.n; k++) {
      let task = null;
      if (inFinal) {
        // Final stretch: a mock paper first thing, then quick revision of each subject in turn.
        if (k === 0) { const s = subjects[mock++ % subjects.length]; task = { subject: s.name, chapters: [], kind: 'mock' }; }
        else { const s = subjects[(di + k) % subjects.length]; task = { subject: s.name, chapters: [], kind: 'final' }; }
      } else {
        // Follow-ups that are due today come first (not the same subject twice in a row if avoidable).
        const ready = due.filter(x => x.at <= di);
        const f = ready.find(x => x.subject !== last) || ready[0];
        const weeklyMock = d.dow === 0 && k === 0 && di > 3 && plan !== 'one';
        if (weeklyMock) { const s = subjects[mock++ % subjects.length]; task = { subject: s.name, chapters: [], kind: 'mock' }; }
        else if (f && (k % 2 === 1 || !queues.some(q => q.done < q.groups.length))) { due.splice(due.indexOf(f), 1); task = f; }
        else task = pickLearn() || (f && due.splice(due.indexOf(f), 1)[0]);
        if (!task && learnt.length) {
          // Everything is covered: more revision rounds, oldest first, mixing subjects.
          let j = 0;
          while (j < learnt.length - 1 && learnt[(cycle + j) % learnt.length].subject === last) j++;
          const g = learnt[(cycle + j) % learnt.length];
          cycle = (cycle + j + 1) % learnt.length;
          task = { subject: g.subject, chapters: g.chapters, kind: 'revise' };
        }
        if (!task) { const s = subjects[(di + k) % subjects.length]; task = { subject: s.name, chapters: [], kind: 'final' }; }
        if (task.kind === 'learn') {
          learnt.push({ subject: task.subject, chapters: task.chapters });
          if (plan !== 'one') due.push({ subject: task.subject, chapters: task.chapters, kind: 'revise', at: di + 3 });
          if (plan === 'full') due.push({ subject: task.subject, chapters: task.chapters, kind: 'practice', at: di + 8 });
        }
      }
      last = task.subject;
      slots.push({ id: `${d.day}-${k}`, day: d.day, start: toTime(t), end: toTime(t + o.slotMin), subject: task.subject, chapters: task.chapters, kind: task.kind, done: false });
      t += o.slotMin + o.breakMin;
    }
  });
  return slots;
}

export const KIND = {
  learn: { label: 'Learn', tool: 'video', tip: 'Watch the video lesson or read the summary, then make your own short notes.' },
  revise: { label: 'Revise', tool: 'flashcards', tip: 'Flashcards and the mind map: say each idea out loud.' },
  practice: { label: 'Practise', tool: 'quiz', tip: 'Take the quiz, then fix every mistake.' },
  mock: { label: 'Mock paper', tool: 'paper', tip: 'A full timed paper. Mark it honestly, then revise what you lost marks on.' },
  final: { label: 'Final revision', tool: 'summary', tip: 'Skim your summaries and redo the questions you got wrong before.' },
};
