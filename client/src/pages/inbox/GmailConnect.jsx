import { useState } from 'react';
import { gmailApi } from './inboxApi.js';

export default function GmailConnect() {
  const [loading, setLoading] = useState(false);

  async function handleConnect() {
    setLoading(true);
    try {
      const { url } = await gmailApi.getAuthUrl();
      window.location.href = url;
    } catch (err) {
      console.error('Failed to get auth URL:', err);
      setLoading(false);
    }
  }

  return (
    <div className="gmail-connect">
      <div className="gmail-connect-card">
        <h2 className="gmail-connect-title">Connect your Gmail</h2>
        <p className="gmail-connect-desc">
          Link your Gmail account to sort your inbox into smart buckets.
        </p>
        <button
          className="gmail-connect-btn"
          onClick={handleConnect}
          disabled={loading}
        >
          {loading ? 'Redirecting…' : 'Connect Gmail'}
        </button>
      </div>
    </div>
  );
}
