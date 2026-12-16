// Optional helper server. It stores nothing: no database, no logs of your notes.
// It serves the built app and fetches YouTube captions, which browsers cannot fetch themselves.
// You can also host the `dist/` folder on any static host; then only YouTube import is unavailable.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36', 'Accept-Language': 'en' };

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

async function youtube(id) {
  if (!/^[\w-]{11}$/.test(id)) throw new Error('That does not look like a YouTube link.');
  const page = await (await fetch(`https://www.youtube.com/watch?v=${id}&hl=en`, { headers: UA })).text();
  const title = (page.match(/<title>(.*?)<\/title>/)?.[1] || 'YouTube video').replace(/ - YouTube$/, '');
  const pr = page.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});(?:var|<\/script>)/s);
  let tracks = [];
  if (pr) { try { tracks = JSON.parse(pr[1]).captions?.playerCaptionsTracklistRenderer?.captionTracks || []; } catch {} }
  if (!tracks.length) throw new Error('This video has no captions I can read. Paste its transcript as text instead.');
  const track = tracks.find(t => t.languageCode?.startsWith('en') && t.kind !== 'asr') || tracks.find(t => t.languageCode?.startsWith('en')) || tracks[0];
  const body = await (await fetch(track.baseUrl + '&fmt=json3', { headers: UA })).text();
  let text = '';
  try { text = JSON.parse(body).events?.filter(e => e.segs).map(e => e.segs.map(s => s.utf8).join('')).join(' ') || ''; }
  catch { text = body.replace(/<[^>]+>/g, ' '); }
  text = text.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
  if (!text) throw new Error('The captions came back empty. Paste the transcript as text instead.');
  return { title, text };
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/youtube') {
    try { send(res, 200, await youtube(url.searchParams.get('id') || '')); }
    catch (e) { send(res, 400, { error: e.message }); }
    return;
  }
  let file = path.join(dist, path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  if (!fs.existsSync(file)) return send(res, 500, 'Run "npm run build" first.', 'text/plain');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=86400' });
  fs.createReadStream(file).pipe(res);
}).listen(port, host, () => console.log(`StudyForge: http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));
