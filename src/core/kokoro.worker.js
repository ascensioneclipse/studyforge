// Runs the Kokoro voice model in the background, entirely on this device.
// The model (about 90 MB) is downloaded once from Hugging Face and then kept in the browser's cache.
import { KokoroTTS } from 'kokoro-js';

let tts = null, loading = null;
async function load(post) {
  if (tts) return tts;
  if (!loading) {
    const webgpu = !!self.navigator?.gpu;
    loading = KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
      dtype: webgpu ? 'fp32' : 'q8',
      device: webgpu ? 'webgpu' : 'wasm',
      progress_callback: p => { if (p.status === 'progress' && p.total) post({ type: 'progress', file: p.file, loaded: p.loaded, total: p.total }); },
    }).catch(async e => {
      if (!webgpu) throw e;
      // Some WebGPU drivers fail; the slower CPU path works everywhere.
      return KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'wasm' });
    });
  }
  try { tts = await loading; } catch (e) { loading = null; throw e; }
  return tts;
}

self.onmessage = async ({ data }) => {
  const post = m => self.postMessage({ id: data.id, ...m });
  try {
    if (data.type === 'load') { await load(post); return post({ type: 'ready' }); }
    if (data.type === 'speak') {
      const model = await load(post);
      const audio = await model.generate(data.text, { voice: data.voice || 'af_heart', speed: data.speed || 1 });
      const blob = audio.toBlob();
      return post({ type: 'audio', buffer: await blob.arrayBuffer() });
    }
  } catch (e) {
    const msg = String(e?.message || e);
    post({ type: 'error', message: /fetch|network|load/i.test(msg) ? 'Could not download it. Check your internet connection and try again.' : msg });
  }
};
