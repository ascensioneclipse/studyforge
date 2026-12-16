// Reads notes in the browser: PDFs (pdf.js), photos, recordings, YouTube captions and NCERT chapters.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { chat, readImages, stt, aiConfig } from './llm.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

// Shrinks a photo so it uploads fast and fits vision-model limits.
export function imageToDataUrl(file, max = 1600) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`Could not open the photo ${file.name}.`)); };
    img.src = url;
  });
}

const READ_NOTES = `Transcribe these notebook or textbook pages into clean study notes.
Keep every fact, definition, formula, diagram label and worked example. Write formulas in LaTeX between $...$.
Describe any diagram in one line in [square brackets]. Fix obvious spelling slips in handwriting.
Leave out names, roll numbers and signatures. Output the notes only.`;

export async function imagesText(dataUrls, instruction = READ_NOTES) {
  const parts = [];
  for (let i = 0; i < dataUrls.length; i += 4) parts.push(await readImages(dataUrls.slice(i, i + 4).map(dataUrl => ({ dataUrl })), instruction));
  return parts.join('\n\n');
}

export async function pdfPages(file, { maxPages = 20 } = {}) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let text = '';
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    let line = '';
    for (const it of tc.items) { line += it.str + (it.hasEOL ? '\n' : ' '); }
    text += line.trim() + '\n\n';
  }
  text = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const images = async () => {
    const out = [];
    for (let p = 1; p <= Math.min(doc.numPages, maxPages); p++) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1.6 });
      const c = document.createElement('canvas');
      c.width = vp.width; c.height = vp.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp, canvas: c }).promise;
      out.push(c.toDataURL('image/jpeg', 0.8));
    }
    return out;
  };
  return { text, images, pages: doc.numPages };
}

export async function pdfText(file) {
  const { text, images } = await pdfPages(file);
  if (text.length > 80) return text;
  // Scanned PDF with no text layer: read the page pictures instead.
  return imagesText(await images());
}

export function youtubeId(url) {
  return String(url).match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/)?.[1] || null;
}
export async function youtubeText(url) {
  const id = youtubeId(url);
  if (!id) throw new Error('That does not look like a YouTube link.');
  let res;
  try { res = await fetch(`${import.meta.env.BASE_URL}api/youtube?id=${id}`); } catch { res = null; }
  const data = res && (res.headers.get('content-type') || '').includes('json') ? await res.json() : null;
  if (!data) throw new Error('YouTube import needs the StudyForge helper (npm start). Paste the video transcript as text instead.');
  if (!res.ok) throw new Error(data.error);
  return data;
}

// Decodes a recording, mixes it to 16 kHz mono and cuts it into 10-minute WAV pieces for transcription.
async function audioChunks(file, seconds = 600) {
  const buf = await file.arrayBuffer();
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  let decoded;
  try { decoded = await ctx.decodeAudioData(buf); }
  catch { throw new Error('Could not read that recording. Try an mp3, m4a, wav or webm file.'); }
  finally { ctx.close(); }
  const rate = 16000;
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * rate), rate);
  const src = off.createBufferSource();
  src.buffer = decoded; src.connect(off.destination); src.start();
  const mono = (await off.startRendering()).getChannelData(0);
  const step = seconds * rate;
  const chunks = [];
  for (let i = 0; i < mono.length; i += step) chunks.push(wav(mono.subarray(i, i + step), rate));
  return chunks;
}
function wav(samples, rate) {
  const b = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const w = (o, s) => [...s].forEach((ch, i) => b.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVEfmt ');
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true);
  b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return new Blob([b], { type: 'audio/wav' });
}
export async function audioText(file) {
  if (!(await aiConfig()).sttModel) throw new Error('Turning recordings into notes needs a speech-to-text model. Add one in Settings → AI model.');
  const chunks = await audioChunks(file);
  const out = [];
  for (let i = 0; i < chunks.length; i++) out.push(await stt(chunks[i], `part${i}.wav`));
  return out.join(' ');
}

export async function chapterText({ cls, subject, chapter, level }) {
  return chat([
    { role: 'system', content: 'You are an experienced Indian school teacher who knows the NCERT textbooks closely.' },
    { role: 'user', content: `Write complete study notes for the NCERT Class ${cls} ${subject} chapter "${chapter}"${level ? `, pitched for ${level}` : ''}.
Follow the textbook's own order of sections. ${/sst|social|history|geograph|politic|civics|economics/i.test(subject)
  ? 'Cover every key term, event with its date, person, place, cause and effect, important map item (described in [brackets]), data or table, the source boxes, and each common exam question type (including map work and source-based questions).'
  : 'Cover every definition, law, formula (in LaTeX between $...$), derivation outline, important diagram (described in [brackets]), worked example and common exam question type.'}
Use Markdown headings for each section. Be thorough: this is the only source the student will study from.` },
  ], { temperature: 0.3 });
}
