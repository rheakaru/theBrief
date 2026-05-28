import { useState, useEffect } from 'react';
import { isLoggedIn, getToken, setToken, clearToken } from './auth.js';
import { api } from './api.js';
import Home from './pages/Home.jsx';
import Onboarding from './pages/Onboarding.jsx';
import LoginPrompt from './components/LoginPrompt.jsx';
import InboxApp from './pages/inbox/InboxApp.jsx';
import PersonalOS from './pages/personalos/PersonalOS.jsx';
import './App.css';

export default function App() {
  const [authed, setAuthed] = useState(null); // null = checking auth
  const [page, setPage] = useState('home');
  const [loginPrompt, setLoginPrompt] = useState(null); // null | { reason }

  useEffect(() => {
    if (isLoggedIn()) {
      api.refresh(getToken())
        .then(r => { setToken(r.jwt); setAuthed(true); })
        .catch(() => { clearToken(); setAuthed(false); });
    } else {
      setAuthed(false);
    }
  }, []);

  function handleAuthRequired(reason) {
    setLoginPrompt({ reason });
  }

  function handleLogin(isNewUser) {
    setLoginPrompt(null);
    setAuthed(true);
    if (isNewUser) setPage('onboarding');
  }

  const isInbox = window.location.pathname.startsWith('/inbox');
  const isPersonalOS = window.location.pathname.startsWith('/personalos');

  // Still checking auth — show nothing briefly
  if (authed === null) {
    return (
      <div style={{
        display: 'flex', justifyContent: 'center', alignItems: 'center',
        height: '100vh', fontFamily: 'var(--font-ui)', color: '#9b9589', fontSize: '0.8rem',
      }}>
        loading…
      </div>
    );
  }

  // Inbox route — auth-protected, separate app shell
  if (isInbox) {
    if (!authed) {
      return (
        <>
          <LoginPrompt
            reason="Sign in to access your inbox"
            onLogin={handleLogin}
            onDismiss={() => { window.location.href = '/'; }}
          />
        </>
      );
    }
    return <InboxApp />;
  }

  // PersonalOS route — auth-protected dashboard combining Brief, Inbox, Schedule, Chapel
  if (isPersonalOS) {
    if (!authed) {
      return (
        <>
          <LoginPrompt
            reason="Sign in to access your personalOS"
            onLogin={handleLogin}
            onDismiss={() => { window.location.href = '/'; }}
          />
        </>
      );
    }
    return (
      <>
        <PersonalOS authed={authed} onAuthRequired={handleAuthRequired} />
        {loginPrompt && (
          <LoginPrompt
            reason={loginPrompt.reason}
            onLogin={handleLogin}
            onDismiss={() => setLoginPrompt(null)}
          />
        )}
      </>
    );
  }

  return (
    <>
      {page === 'onboarding' ? (
        <Onboarding onDone={() => setPage('home')} />
      ) : (
        <Home authed={authed} onAuthRequired={handleAuthRequired} />
      )}
      {loginPrompt && (
        <LoginPrompt
          reason={loginPrompt.reason}
          onLogin={handleLogin}
          onDismiss={() => setLoginPrompt(null)}
        />
      )}
    </>
  );
}
