import { useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import FlashCard from './FlashCard.jsx';
import { gmailApi } from './inboxApi.js';

function getDepthClass(count) {
  if (count <= 2) return '';
  if (count <= 10) return 'bucket-card--depth-1';
  if (count <= 25) return 'bucket-card--depth-2';
  return 'bucket-card--depth-3';
}

export default function BucketView({
  bucketKey,
  bucketLabel,
  subBuckets,
  emails: initialEmails,
  onBack,
  onReply,
  onExpand,
  onRemove,
  onMarkAllRead,
}) {
  const [emails, setEmails] = useState(initialEmails);
  const [collapsing, setCollapsing] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const [activeSub, setActiveSub] = useState('all');
  const label = bucketLabel || bucketKey;
  const depth = getDepthClass(emails.length);

  // Count emails per sub-bucket (for displaying numbers on chips)
  const subCounts = useMemo(() => {
    if (!subBuckets) return null;
    const counts = { all: emails.length };
    for (const sub of subBuckets) {
      if (sub.id === 'all') continue;
      counts[sub.id] = emails.filter(e => e.subBucket === sub.id).length;
    }
    return counts;
  }, [emails, subBuckets]);

  // Apply the sub-bucket filter
  const visibleEmails = useMemo(() => {
    if (!subBuckets || activeSub === 'all') return emails;
    return emails.filter(e => e.subBucket === activeSub);
  }, [emails, activeSub, subBuckets]);

  const unread = visibleEmails.filter(e => e.isUnread).length;

  const handleRemove = useCallback((emailId) => {
    setEmails(prev => prev.filter(e => e.id !== emailId));
    if (onRemove) onRemove(emailId);
  }, [onRemove]);

  async function handleMarkAllRead() {
    if (markingRead || unread === 0) return;
    setMarkingRead(true);
    // Only mark the currently-visible (filtered) emails as read
    const unreadIds = visibleEmails.filter(e => e.isUnread).map(e => e.id);
    try {
      await gmailApi.markReadBatch(unreadIds);
      setEmails(prev => prev.map(e =>
        unreadIds.includes(e.id) ? { ...e, isUnread: false } : e
      ));
      if (onMarkAllRead) onMarkAllRead();
    } catch (err) {
      console.error('Mark all read failed:', err);
    } finally {
      setMarkingRead(false);
    }
  }

  function handleCollapse() {
    setCollapsing(true);
    setTimeout(() => onBack(), 450);
  }

  return (
    <div className="bucket-view">
      <div className="bucket-view-header">
        <button className="bucket-view-back" onClick={handleCollapse}>
          &larr;
        </button>

        <motion.div
          className={`bucket-card bucket-card--mini ${depth}`}
          layoutId={`bucket-${bucketKey}`}
          onClick={handleCollapse}
          style={{ cursor: 'pointer' }}
        >
          <span className="bucket-card-name">{label}</span>
          <span className="bucket-card-count">{emails.length}</span>
          {unread > 0 && <span className="unread-badge">{unread}</span>}
        </motion.div>

        <h2 className="bucket-view-title">{label}</h2>

        {unread > 0 && (
          <button
            className="bucket-view-mark-read"
            onClick={handleMarkAllRead}
            disabled={markingRead}
          >
            {markingRead ? 'marking…' : 'mark all as read'}
          </button>
        )}
      </div>

      {subBuckets && emails.length > 0 && (
        <div className="sub-bucket-tabs">
          {subBuckets.map(sub => (
            <button
              key={sub.id}
              className={`sub-bucket-tab ${activeSub === sub.id ? 'sub-bucket-tab--active' : ''}`}
              onClick={() => setActiveSub(sub.id)}
            >
              {sub.name}
              {subCounts && subCounts[sub.id] !== undefined && (
                <span className="sub-bucket-tab-count">{subCounts[sub.id]}</span>
              )}
            </button>
          ))}
        </div>
      )}

      <div className="flashcard-grid">
        <AnimatePresence mode="popLayout">
          {!collapsing && visibleEmails.map((email, i) => (
            <FlashCard
              key={email.id}
              email={email}
              bucketKey={bucketKey}
              index={i}
              onReply={onReply}
              onExpand={onExpand}
              onRemove={handleRemove}
            />
          ))}
        </AnimatePresence>
      </div>

      {visibleEmails.length === 0 && (
        <p className="bucket-view-empty">
          {emails.length === 0 ? 'No emails in this bucket.' : 'No emails in this sub-bucket.'}
        </p>
      )}
    </div>
  );
}
