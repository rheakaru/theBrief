import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { setToken } from '../auth.js';
import { trackEvent } from '../analytics.js';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

const MESSAGES = {
  location: {
    title: 'Set your location',
    body: 'Create an account to get local and state news tailored to where you are.',
  },
  interest: {
    title: 'Add custom topics',
    body: 'Create an account to add topic tabs like climate, AI, or sport.',
  },
  question: {
    title: 'Ask Claude anything',
    body: 'Create an account to ask questions about stories and get instant AI answers.',
  },
  follow: {
    title: 'Follow this story',
    body: 'Create an account to follow stories and get updates as they develop.',
  },
  nudge: {
    title: 'Enjoying The Brief?',
    body: 'Log in to set your location, add custom topics, and save your reading history.',
  },
};

export default function LoginPrompt({ reason, onLogin, onDismiss }) {
  const btnRef = useRef(null);
  const [error, setError] = useState('');
  const msg = MESSAGES[reason] || MESSAGES.nudge;

  useEffect(() => {
    function init() {
      if (!window.google?.accounts?.id || !btnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredential,
        ux_mode: 'popup',
      });
      window.google.accounts.id.renderButton(btnRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'signin_with',
        shape: 'rectangular',
        logo_alignment: 'left',
      });
    }

    if (window.google?.accounts?.id) {
      init();
    } else {
      const script = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
      if (script) script.addEventListener('load', init);
    }
  }, []);

  async function handleCredential({ credential }) {
    setError('');
    try {
      const result = await api.googleSignIn(credential);
      setToken(result.jwt);
      trackEvent(result.isNewUser ? 'sign_up' : 'login', { method: 'google' });
      onLogin(result.isNewUser);
    } catch (_) {
      setError('Sign-in failed — please try again.');
    }
  }

  return (
    <div className="login-prompt-overlay" onClick={onDismiss}>
      <div className="login-prompt-modal" onClick={e => e.stopPropagation()}>
        <button className="login-prompt-close" onClick={onDismiss}>×</button>
        <h2 className="login-prompt-title">{msg.title}</h2>
        <p className="login-prompt-body">{msg.body}</p>
        <div ref={btnRef} className="login-prompt-btn" />
        {error && <p className="landing-error">{error}</p>}
      </div>
    </div>
  );
}
