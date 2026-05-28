import { useState, useEffect } from 'react';
import { AnimatePresence, LayoutGroup } from 'framer-motion';
import { api } from '../../api.js';
import { gmailApi } from './inboxApi.js';
import { classifyEmails, subBucketsFor } from './classify.js';
import { defaultConfigFor } from './inboxConfigDefaults.js';
import {
  getInboxCache,
  setInboxCache,
  removeCachedEmail,
  markCachedReadBatch,
} from './inboxCache.js';
import GmailConnect from './GmailConnect.jsx';
import InboxGrid from './InboxGrid.jsx';
import BucketView from './BucketView.jsx';
import EmailModal from './EmailModal.jsx';
import SuggestEmails from './SuggestEmails.jsx';
import InboxSettings from './InboxSettings.jsx';

export default function InboxApp() {
  const [gmailConnected, setGmailConnected] = useState(null);
  const [userEmail, setUserEmail] = useState('');
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [config, setConfig] = useState(null);
  const [classified, setClassified] = useState({ order: [], labels: {}, buckets: {} });

  const [view, setView] = useState('grid');
  const [activeBucket, setActiveBucket] = useState(null);
  const [modal, setModal] = useState(null);

  // ─── Favicon swap ─────────────────────────────────────────────────────────
  useEffect(() => {
    const favicon = document.querySelector('link[rel="icon"]');
    const appleTouchIcon = document.querySelector('link[rel="apple-touch-icon"]');
    const themeColor = document.querySelector('meta[name="theme-color"]');
    const title = document.title;

    if (favicon) favicon.href = '/icon-inbox.svg';
    if (appleTouchIcon) appleTouchIcon.href = '/icon-inbox-180.png';
    if (themeColor) themeColor.content = '#f5f2ec';
    document.title = 'The Brief Inbox';

    return () => {
      if (favicon) favicon.href = '/icon.svg';
      if (appleTouchIcon) appleTouchIcon.href = '/apple-touch-icon.png';
      if (themeColor) themeColor.content = '#1c1b18';
      document.title = title;
    };
  }, []);

  useEffect(() => {
    api.getProfile().then(setProfile).catch(() => {});
  }, []);

  // ─── Initial: OAuth callback + status + paint from cache ────────────────
  useEffect(() => {
    async function init() {
      try {
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        if (code) {
          await gmailApi.callback(code);
          window.history.replaceState({}, '', '/inbox');
        }

        const status = await gmailApi.getStatus();
        const email = status.email || '';
        setUserEmail(email);

        if (status.connected) {
          // Load config (seed with default if none exists yet)
          const configRes = await gmailApi.getInboxConfig();
          const effective = configRes.config || defaultConfigFor(email);
          setConfig(effective);
          if (!configRes.config) {
            // Silently seed Firestore with the default so the user has something to edit
            gmailApi.saveInboxConfig(effective).catch(() => {});
          }

          // Paint from cache synchronously if available
          const cached = getInboxCache(email);
          if (cached) {
            const sentContacts = new Set((cached.sentContacts || []).map(e => e.toLowerCase()));
            const result = classifyEmails(cached.emails, sentContacts, email, effective);
            setClassified(result);
            setLastUpdated(cached.updatedAt);
            setLoading(false);
          }
        }

        setGmailConnected(status.connected);
      } catch (err) {
        console.error('Inbox init error:', err);
        setGmailConnected(false);
      }
    }
    init();
  }, []);

  // ─── Always fetch fresh once connected + config loaded ──────────────────
  useEffect(() => {
    if (!gmailConnected || !config) return;

    const hasCache = !!getInboxCache(userEmail);
    if (hasCache) setRefreshing(true);

    async function fetchFresh() {
      try {
        const [emailsData, sentData] = await Promise.all([
          gmailApi.getEmails(),
          gmailApi.getSentContacts(),
        ]);
        const freshEmails = emailsData.emails || [];
        const freshSent = sentData.recipients || [];
        const sentContacts = new Set(freshSent.map(e => e.toLowerCase()));
        const result = classifyEmails(freshEmails, sentContacts, userEmail, config);
        setClassified(result);
        setLastUpdated(Date.now());
        setInboxCache({ userEmail, emails: freshEmails, sentContacts: freshSent });
      } catch (err) {
        console.error('Failed to refresh emails:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    }
    fetchFresh();
  }, [gmailConnected, userEmail, config]);

  // ─── Handlers ────────────────────────────────────────────────────────────

  function handleBucketClick(key) {
    setActiveBucket(key);
    if (key === 'suggestEmails') setView('suggest');
    else setView('bucket');
  }

  function handleBack() {
    setView('grid');
    setActiveBucket(null);
  }

  function handleRemoveFromBucket(bucketKey, emailId) {
    setClassified(prev => {
      const buckets = { ...prev.buckets };
      // Remove from current bucket
      buckets[bucketKey] = (buckets[bucketKey] || []).filter(e => e.id !== emailId);
      // Also remove from any cross-cutting buckets (e.g. starred)
      config?.buckets?.forEach(b => {
        if (b.crossCutting && b.id !== bucketKey) {
          buckets[b.id] = (buckets[b.id] || []).filter(e => e.id !== emailId);
        }
      });
      return { ...prev, buckets };
    });
    removeCachedEmail(userEmail, emailId);
  }

  function handleMarkAllRead(bucketKey) {
    const bucketEmails = classified.buckets[bucketKey] || [];
    const ids = bucketEmails.filter(e => e.isUnread).map(e => e.id);
    setClassified(prev => {
      const buckets = { ...prev.buckets };
      buckets[bucketKey] = (buckets[bucketKey] || []).map(e => ({ ...e, isUnread: false }));
      return { ...prev, buckets };
    });
    markCachedReadBatch(userEmail, ids);
  }

  // ─── Render ──────────────────────────────────────────────────────────────

  // Settings subroute is auth-only — doesn't require Gmail connection.
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/inbox/settings')) {
    return <InboxSettings />;
  }

  if (gmailConnected === null) {
    return (<div className="inbox-loading"><span>checking gmail…</span></div>);
  }
  if (!gmailConnected) return <GmailConnect />;

  const activeSubBuckets = activeBucket ? subBucketsFor(config, activeBucket) : null;

  return (
    <LayoutGroup>
      <div className="inbox-app">
        <AnimatePresence mode="wait">
          {view === 'grid' ? (
            <InboxGrid
              key="grid"
              order={classified.order}
              labels={classified.labels}
              buckets={classified.buckets}
              profile={profile}
              loading={loading}
              refreshing={refreshing}
              lastUpdated={lastUpdated}
              onBucketClick={handleBucketClick}
            />
          ) : view === 'suggest' ? (
            <SuggestEmails key="suggest" onBack={handleBack} />
          ) : (
            <BucketView
              key={`bucket-${activeBucket}`}
              bucketKey={activeBucket}
              bucketLabel={classified.labels[activeBucket]}
              subBuckets={activeSubBuckets}
              emails={classified.buckets[activeBucket] || []}
              onBack={handleBack}
              onReply={(email) => setModal({ email, mode: 'reply' })}
              onExpand={(email) => setModal({ email, mode: 'expand' })}
              onRemove={(id) => handleRemoveFromBucket(activeBucket, id)}
              onMarkAllRead={() => handleMarkAllRead(activeBucket)}
            />
          )}
        </AnimatePresence>

        {modal && (
          <EmailModal
            email={modal.email}
            mode={modal.mode}
            onClose={() => setModal(null)}
          />
        )}
      </div>
    </LayoutGroup>
  );
}
