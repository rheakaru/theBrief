import { useState, useEffect } from 'react';
import { gmailApi } from '../inbox/inboxApi.js';
import { classifyEmails } from '../inbox/classify.js';
import { defaultConfigFor } from '../inbox/inboxConfigDefaults.js';
import { getInboxCache, setInboxCache } from '../inbox/inboxCache.js';

function getDepthClass(count) {
  if (count <= 2) return '';
  if (count <= 10) return 'bucket-card--depth-1';
  if (count <= 25) return 'bucket-card--depth-2';
  return 'bucket-card--depth-3';
}

export default function InboxWidget() {
  const [connected, setConnected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [classified, setClassified] = useState({ order: [], labels: {}, buckets: {} });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const status = await gmailApi.getStatus();
        if (cancelled) return;
        if (!status.connected) {
          setConnected(false);
          setLoading(false);
          return;
        }
        setConnected(true);

        const email = status.email || '';

        // Load config (fall back to default)
        const configRes = await gmailApi.getInboxConfig().catch(() => ({ config: null }));
        const config = configRes.config || defaultConfigFor(email);

        // Paint from cache first
        const cached = getInboxCache(email);
        if (cached) {
          const sentContacts = new Set((cached.sentContacts || []).map(e => e.toLowerCase()));
          const result = classifyEmails(cached.emails, sentContacts, email, config);
          if (!cancelled) {
            setClassified(result);
            setLoading(false);
          }
        }

        // Background refresh
        const [emailsData, sentData] = await Promise.all([
          gmailApi.getEmails(),
          gmailApi.getSentContacts(),
        ]);
        if (cancelled) return;
        const sentContacts = new Set(sentData.recipients.map(e => e.toLowerCase()));
        const result = classifyEmails(emailsData.emails, sentContacts, email, config);
        setClassified(result);
        setInboxCache({
          userEmail: email,
          emails: emailsData.emails,
          sentContacts: sentData.recipients,
        });
      } catch (err) {
        console.error('Inbox widget load failed:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  if (connected === false) {
    return (
      <div className="inbox-widget-empty">
        <p>Gmail not connected.</p>
        <a className="inbox-widget-cta" href="/inbox">Go to Inbox to connect →</a>
      </div>
    );
  }

  const { order, labels, buckets } = classified;

  return (
    <div className="inbox-widget">
      <a className="inbox-widget-suggest" href="/inbox?suggest=1">
        <span className="inbox-widget-suggest-label">Emails you should send</span>
        <span className="inbox-widget-suggest-arrow">→</span>
      </a>

      <div className="inbox-widget-grid">
        {(order || []).map(key => {
          const emails = buckets?.[key] || [];
          const unread = emails.filter(e => e.isUnread).length;
          const depth = loading ? '' : getDepthClass(emails.length);
          return (
            <a
              key={key}
              href={`/inbox#${key}`}
              className={`bucket-card bucket-card--widget ${depth} ${loading ? 'bucket-card--loading' : ''}`}
            >
              <span className="bucket-card-name">{labels[key]}</span>
              {loading ? (
                <span className="bucket-card-loading-text">…</span>
              ) : (
                <span className="bucket-card-count">{emails.length}</span>
              )}
              {unread > 0 && !loading && (
                <span className="unread-badge">{unread}</span>
              )}
            </a>
          );
        })}
      </div>
    </div>
  );
}
