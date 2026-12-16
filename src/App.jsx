import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Link, Navigate, useLocation } from 'react-router-dom';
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
import Viva from './pages/Viva.jsx';
import Boards from './pages/Boards.jsx';
import { DialogProvider } from './components/Dialog.jsx';
import ConnectButton from './components/Connect.jsx';
import Onboarding from './components/Onboarding.jsx';
import { finishOpenRouterConnect } from './core/openrouter.js';
import { Capacitor } from '@capacitor/core';
import Search from './components/Search.jsx';
import { SideExtras, useNarrow } from './components/Side.jsx';
import { loadTheme } from './theme.js';

const NAV = [
  ['/', 'home', 'Home'], ['/ask', 'ask', 'Ask'], ['/library', 'library', 'My notes'],
  ['/exams', 'exam', 'Exam prep'], ['/papers', 'papers', 'Past papers'], ['/settings', 'settings', 'Settings'],
];

export default function App() {
  const [user, setUser] = useState(undefined);
  const [config, setConfig] = useState(null);
  const [toast, setToast] = useState('');
  const [searching, setSearching] = useState(false);
  const [look, setLook] = useState(loadTheme);
  const narrow = useNarrow();
  const section = useLocation().pathname.split('/')[1];
  const [skipped, setSkipped] = useState(() => sessionStorage.getItem('sf_skip_connect') === '1');

  useEffect(() => {
    // Coming back from OpenRouter's sign-in? Swap the code for a key before loading the app.
    finishOpenRouterConnect()
      .then(msg => { if (msg) setToast(msg.text); })
      .catch(e => setToast(`Could not finish connecting: ${e.message}`))
      .finally(() => api.get('/me').then(d => setUser(d.user)).catch(e => setUser({ error: e.message })));
    // Android app: the browser sign-in returns through a studyforge:// link.
    if (!Capacitor.isNativePlatform()) return;
    let handle;
    const finish = async url => {
      if (!url?.startsWith('studyforge://')) return;
      const { Browser } = await import('@capacitor/browser');
      Browser.close().catch(() => {});
      try {
        const msg = await finishOpenRouterConnect(new URL(url.replace('studyforge://', 'https://x/')).searchParams);
        if (msg) { setToast(msg.text); setConfig(await api.get('/config')); }
      } catch (e) { setToast(`Could not finish connecting: ${e.message}`); }
    };
    import('@capacitor/app').then(async ({ App: CapApp }) => {
      handle = await CapApp.addListener('appUrlOpen', e => finish(e.url));
      const launch = await CapApp.getLaunchUrl();
      if (launch?.url) finish(launch.url);
    });
    return () => handle?.remove();
  }, []);
  useEffect(() => {
    if (user) api.get('/config').then(c => { setConfig(c); configureSpeech(c, user.prefs); });
  }, [user?.id]);
  useEffect(() => { if (config && user) configureSpeech(config, user.prefs); }, [user?.prefs?.language]);
  useEffect(() => {
    const onTheme = () => setLook(loadTheme());
    const onKey = e => {
      const typing = /input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable;
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); setSearching(true); }
    };
    const onSearch = () => setSearching(true);
    window.addEventListener('sf-search', onSearch);
    window.addEventListener('sf-theme', onTheme);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('sf-search', onSearch); window.removeEventListener('sf-theme', onTheme); window.removeEventListener('keydown', onKey); };
  }, []);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), toast.length > 60 ? 6000 : 2600); return () => clearTimeout(t); } }, [toast]);

  if (user === undefined) return null;
  if (user.error) return <div className="main"><p className="error">Could not reach the StudyForge server: {user.error}</p></div>;
  if (!config) return null;

  return (
    <AppCtx.Provider value={{ user, setUser, config, setConfig, notify: setToast, look, narrow }}>
      <DialogProvider>
      <div className="shell">
        <nav className="nav" aria-label="Main">
          <Link to="/" className="brand"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />StudyForge</Link>
          <button className="search-btn desk" onClick={() => setSearching(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
            Search<kbd>Ctrl K</kbd>
          </button>
          {NAV.map(([to, icon, label]) => (
            <NavLink key={to} to={to} end={to === '/'} className="navlink"><Icon name={icon} />{label}</NavLink>
          ))}
          <div className="spacer" />
          {!narrow && <SideExtras notify={setToast} look={look} />}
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
          <div className="page-enter" key={section}>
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
            <Route path="/viva/:id" element={<Viva />} />
            <Route path="/boards" element={<Boards />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
          </div>
        </main>
      </div>
      {!config.aiConfigured && !skipped && <Onboarding onClose={() => { sessionStorage.setItem('sf_skip_connect', '1'); setSkipped(true); }} />}
      <Search open={searching} onClose={() => setSearching(false)} />
      {toast && <div className="toast" role="status">{toast}</div>}
      </DialogProvider>
    </AppCtx.Provider>
  );
}
