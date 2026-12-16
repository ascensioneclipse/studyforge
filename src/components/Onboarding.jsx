import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../ctx.js';
import ConnectButton from './Connect.jsx';
import { Capacitor } from '@capacitor/core';

// The first thing a new student sees: connect an AI, in one click.
export default function Onboarding({ onClose }) {
  const { setConfig } = useApp();
  const [mode, setMode] = useState('main');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function useLocal() {
    setBusy(true); setError('');
    await api.put('/ai', { llm_base_url: 'http://localhost:11434/v1', llm_api_key: '' });
    try {
      await api.post('/ai/test');
      setConfig(await api.get('/config'));
      onClose();
    } catch (e) {
      setError(e.message);
      setConfig(await api.get('/config'));
    }
    setBusy(false);
  }

  return (
    <div className="onboard-back">
      <div className="onboard" role="dialog" aria-modal="true" aria-labelledby="ob-title">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="onboard-logo" />
        <h1 id="ob-title">Connect an AI to get started</h1>
        <p className="onboard-lead">StudyForge uses an AI model to turn your notes into lessons, quizzes and plans. Connect one in one click: sign in with OpenRouter and a free model is set up for you.</p>
        {mode === 'main' && (
          <>
            <ConnectButton className="btn primary onboard-cta">Connect a free AI in one click</ConnectButton>
            <p className="faint" style={{ margin: '10px 0 0' }}>Google sign-in works. No key to copy. Your notes stay in this browser and are only sent to the model to make your lessons.</p>
            <div className="onboard-alt">
              {!Capacitor.isNativePlatform() && <button className="btn ghost" onClick={() => setMode('local')}>Run a model on this computer (most private)</button>}
              <Link className="btn ghost" to="/settings#ai" onClick={onClose}>I have an API key</Link>
            </div>
          </>
        )}
        {mode === 'local' && (
          <div className="stack" style={{ textAlign: 'left' }}>
            <p style={{ margin: 0 }}>Install <a href="https://ollama.com/download" target="_blank" rel="noreferrer">Ollama</a>, then run these in a terminal. Nothing you study ever leaves your computer.</p>
            <pre className="onboard-code">ollama pull llama3.1{'\n'}OLLAMA_ORIGINS=* ollama serve</pre>
            {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
            <div className="row">
              <button className="btn primary" onClick={useLocal} disabled={busy}>{busy ? 'Checking…' : 'Ollama is running, connect it'}</button>
              <button className="btn ghost" onClick={() => { setMode('main'); setError(''); }}>Back</button>
            </div>
          </div>
        )}
        <button className="onboard-skip" onClick={onClose}>Skip for now</button>
      </div>
    </div>
  );
}
