import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Link, Navigate } from 'react-router-dom';
import { api } from './api.js';
import { AppCtx } from './ctx.js';
import { configureSpeech } from './speech.js';
import Icon from './components/Icon.jsx';
import Home from './pages/Home.jsx';
import Library from './pages/Library.jsx';
import Source from './pages/Source.jsx';
import Item from './pages/Item.jsx';
import Ask from './pages/Ask.jsx';
import Exams from './pages/Exams.jsx';
import Exam from './pages/Exam.jsx';
import Papers from './pages/Papers.jsx';
import Paper from './pages/Paper.jsx';
import Settings from './pages/Settings.jsx';
import { DialogProvider } from './components/Dialog.jsx';
import ConnectButton from './components/Connect.jsx';
import Onboarding from './components/Onboarding.jsx';
import { finishOpenRouterConnect } from './core/openrouter.js';

const NAV = [
  ['/', 'home', 'Home'], ['/ask', 'ask', 'Ask'], ['/library', 'library', 'My notes'],
  ['/exams', 'exam', 'Exam prep'], ['/papers', 'papers', 'Past papers'], ['/settings', 'settings', 'Settings'],
];

export default function App() {
  const [user, setUser] = useState(undefined);
  const [config, setConfig] = useState(null);
  const [toast, setToast] = useState('');
  const [skipped, setSkipped] = useState(() => sessionStorage.getItem('sf_skip_connect') === '1');

  useEffect(() => {
    // Coming back from OpenRouter's sign-in? Swap the code for a key before loading the app.
    finishOpenRouterConnect()
      .then(msg => { if (msg) setToast(msg.text); })
      .catch(e => setToast(`Could not finish connecting: ${e.message}`))
      .finally(() => api.get('/me').then(d => setUser(d.user)).catch(e => setUser({ error: e.message })));
  }, []);
  useEffect(() => {
    if (user) api.get('/config').then(c => { setConfig(c); configureSpeech(c, user.prefs); });
  }, [user?.id]);
  useEffect(() => { if (config && user) configureSpeech(config, user.prefs); }, [user?.prefs?.language]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), toast.length > 60 ? 6000 : 2600); return () => clearTimeout(t); } }, [toast]);

  if (user === undefined) return null;
  if (user.error) return <div className="main"><p className="error">Could not reach the StudyForge server: {user.error}</p></div>;
  if (!config) return null;

  return (
    <AppCtx.Provider value={{ user, setUser, config, setConfig, notify: setToast }}>
      <DialogProvider>
      <div className="shell">
        <nav className="nav" aria-label="Main">
          <Link to="/" className="brand"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />StudyForge</Link>
          {NAV.map(([to, icon, label]) => (
            <NavLink key={to} to={to} end={to === '/'} className="navlink"><Icon name={icon} />{label}</NavLink>
          ))}
          <div className="spacer" />
        </nav>
        <main className="main">
          {!config.aiConfigured && (
            <div className="connect-card">
              <div>
                <b>Connect an AI to start making lessons</b>
                <p className="muted" style={{ margin: '4px 0 0' }}>Sign in with OpenRouter and StudyForge sets up a free model for you. No key to copy.</p>
              </div>
              <div className="row">
                <ConnectButton />
                <Link to="/settings#ai" className="btn ghost">Other options</Link>
              </div>
            </div>
          )}
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/ask" element={<Ask />} />
            <Route path="/ask/:id" element={<Ask />} />
            <Route path="/library" element={<Library />} />
            <Route path="/sources/:id" element={<Source />} />
            <Route path="/items/:id" element={<Item />} />
            <Route path="/exams" element={<Exams />} />
            <Route path="/exams/:id" element={<Exam />} />
            <Route path="/papers" element={<Papers />} />
            <Route path="/papers/:id" element={<Paper />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </main>
      </div>
      {!config.aiConfigured && !skipped && <Onboarding onClose={() => { sessionStorage.setItem('sf_skip_connect', '1'); setSkipped(true); }} />}
      {toast && <div className="toast" role="status">{toast}</div>}
      </DialogProvider>
    </AppCtx.Provider>
  );
}
