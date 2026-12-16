import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './theme.js';
import App from './App.jsx';
import './styles.css';

// The Android app's sign-in comes back here in the phone's browser: hand the code to the app.
const back = new URLSearchParams(location.search);
if (back.get('app') === '1' && back.get('code')) {
  const q = new URLSearchParams({ code: back.get('code'), state: back.get('state') || '' });
  const intent = `intent://auth?${q}#Intent;scheme=studyforge;package=io.github.ascensioneclipse.studyforge;end`;
  document.getElementById('root').innerHTML = `<main class="bounce"><img src="${import.meta.env.BASE_URL}favicon.svg" alt="" width="56" height="56"><h1>Signed in</h1><p>Going back to the StudyForge app…</p><a class="btn primary big" href="${intent}">Open StudyForge</a></main>`;
  location.href = intent;
} else createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}><App /></BrowserRouter>
  </React.StrictMode>,
);
