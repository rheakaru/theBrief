import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { setToken } from '../auth.js';
import { trackEvent } from '../analytics.js';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

export default function Landing({ onSignedIn }) {
  const btnRef = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) {
      setError('Google sign-in is not configured.');
      return;
    }

    function initGoogle() {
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

    // Script may already be loaded (cached), or we wait for it
    if (window.google?.accounts?.id) {
      initGoogle();
    } else {
      const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
      if (existing) {
        existing.addEventListener('load', initGoogle);
      }
    }
  }, []);

  async function handleCredential({ credential }) {
    setError('');
    try {
      const result = await api.googleSignIn(credential);
      setToken(result.jwt);
      trackEvent(result.isNewUser ? 'sign_up' : 'login', { method: 'google' });
      onSignedIn(result.isNewUser);
    } catch (err) {
      setError('Sign-in failed — please try again.');
    }
  }

  return (
    <div className="landing">
      <h1 className="landing-title">the brief</h1>
      <p className="landing-subtitle">news, without the overwhelm</p>
      <div className="landing-google-btn" ref={btnRef} />
      {error && <span className="landing-error">{error}</span>}
    </div>
  );
}
