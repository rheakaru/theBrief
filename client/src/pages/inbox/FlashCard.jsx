import { useState } from 'react';
import { motion } from 'framer-motion';
import { gmailApi } from './inboxApi.js';
import { BLOCKABLE_BUCKETS } from './classify.js';

function relativeTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const now = Date.now();
  const diff = now - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function FlashCard({ email, bucketKey, onReply, onExpand, onRemove, index }) {
  const [starred, setStarred] = useState(email.isStarred);
  const [trashing, setTrashing] = useState(false);
  const [blocking, setBlocking] = useState(false);

  const canBlock = BLOCKABLE_BUCKETS.has(bucketKey);
  const hasUnsubscribe = !!email.listUnsubscribe;

  async function handleStar(e) {
    e.stopPropagation();
    const next = !starred;
    setStarred(next);
    try {
      await gmailApi.starMessage(email.id, next);
    } catch {
      setStarred(!next);
    }
  }

  async function handleTrash(e) {
    e.stopPropagation();
    setTrashing(true);
    try {
      await gmailApi.trashMessage(email.id);
      onRemove(email.id);
    } catch {
      setTrashing(false);
    }
  }

  async function handleBlock(e) {
    e.stopPropagation();
    if (blocking) return;
    setBlocking(true);
    try {
      if (hasUnsubscribe) {
        await gmailApi.unsubscribe(email.id);
      } else {
        await gmailApi.blockSender(email.from.email);
      }
      await gmailApi.trashMessage(email.id);
      onRemove(email.id);
    } catch (err) {
      console.error('Block failed:', err);
      setBlocking(false);
    }
  }

  function handleCardClick() {
    onExpand(email);
  }

  return (
    <motion.div
      className="flashcard"
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.85 }}
      transition={{ delay: Math.min(index * 0.02, 0.4), duration: 0.25 }}
      onClick={handleCardClick}
    >
      <div className="flashcard-header">
        <span className="flashcard-sender-name">{email.from.name || email.from.email}</span>
        <span className="flashcard-time">{relativeTime(email.date)}</span>
      </div>
      {email.from.name && (
        <span className="flashcard-sender-email">{email.from.email}</span>
      )}
      <p className="flashcard-subject">{email.subject}</p>
      <p className="flashcard-snippet">{email.snippet}</p>

      <div className="flashcard-actions">
        <button
          className={`flashcard-action ${starred ? 'flashcard-action--active' : ''}`}
          onClick={handleStar}
          title="Star"
        >
          {starred ? '★' : '☆'}
        </button>
        <button
          className="flashcard-action flashcard-action--danger"
          onClick={handleTrash}
          disabled={trashing}
          title="Delete"
        >
          🗑
        </button>
        <button
          className="flashcard-action"
          onClick={(e) => { e.stopPropagation(); onReply(email); }}
          title="Reply"
        >
          ↩
        </button>
        {canBlock && (
          <button
            className="flashcard-action flashcard-action--danger"
            onClick={handleBlock}
            disabled={blocking}
            title={hasUnsubscribe ? 'Unsubscribe' : 'Block sender'}
          >
            {hasUnsubscribe ? '✂' : '⊘'}
          </button>
        )}
      </div>
    </motion.div>
  );
}
