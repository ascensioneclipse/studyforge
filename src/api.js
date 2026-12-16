// Pages talk to the in-browser backend (src/core/local.js) through this small API-shaped wrapper.
import { handle } from './core/local.js';

async function req(method, url, body) {
  try {
    return await handle(method, url, body);
  } catch (e) {
    const err = new Error(e.message || 'Something went wrong.');
    err.status = e.status || 500;
    throw err;
  }
}
export const api = {
  get: u => req('GET', u),
  post: (u, b = {}) => req('POST', u, b),
  put: (u, b) => req('PUT', u, b),
  patch: (u, b) => req('PATCH', u, b),
  del: u => req('DELETE', u),
};

// Streams a chat answer: `on` gets { sources, token, done } callbacks.
export async function streamPost(url, body, on) {
  await handle('STREAM', url, body, (ev, data) => on[ev]?.(data));
}

export const TOOL_INFO = {
  video: { name: 'Video lesson', blurb: 'Narrated scenes with diagrams' },
  podcast: { name: 'Podcast', blurb: 'Two hosts talk it through' },
  mindmap: { name: 'Mind map', blurb: 'The whole chapter on one page' },
  quiz: { name: 'Quiz', blurb: 'Multiple choice with explanations' },
  flashcards: { name: 'Flashcards', blurb: 'Flip, recall, repeat' },
  summary: { name: 'Summary', blurb: 'Short revision notes' },
  paper: { name: 'Practice paper', blurb: 'Board-style, marked for you' },
  oral: { name: 'Oral test', blurb: 'Answer out loud, get feedback' },
};
export const TOOL_ORDER = ['video', 'podcast', 'mindmap', 'quiz', 'flashcards', 'summary', 'paper', 'oral'];

export { today as localToday } from './core/db.js';
import { today } from './core/db.js';
export function daysUntil(day, from) {
  const a = new Date((from || today()) + 'T12:00:00');
  const b = new Date(day + 'T12:00:00');
  return Math.round((b - a) / 86400000);
}
export function fmtDay(day, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return new Date(day + 'T12:00:00').toLocaleDateString(undefined, opts);
}
