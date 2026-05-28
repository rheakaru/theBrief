import { useState, useEffect, useRef } from 'react';
import { gmailApi } from './inboxApi.js';

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });
}

export default function EmailModal({ email, mode, onClose }) {
  const [thread, setThread] = useState(null);
  const [threadLoading, setThreadLoading] = useState(true);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [showReply, setShowReply] = useState(mode === 'reply');
  const replyRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function fetchThread() {
      try {
        const data = await gmailApi.getThread(email.threadId);
        if (!cancelled) setThread(data.messages);
      } catch (err) {
        console.error('Failed to fetch thread:', err);
      } finally {
        if (!cancelled) setThreadLoading(false);
      }
    }
    fetchThread();
    return () => { cancelled = true; };
  }, [email.threadId]);

  useEffect(() => {
    if (showReply && replyRef.current) {
      replyRef.current.focus();
    }
  }, [showReply, threadLoading]);

  async function handleSend() {
    if (!replyText.trim()) return;
    setSending(true);
    try {
      // Use thread data if available, otherwise fall back to card data
      const lastMsg = thread && thread.length > 0 ? thread[thread.length - 1] : null;
      const toAddr = lastMsg ? lastMsg.from.email : email.from.email;
      const inReplyTo = lastMsg ? lastMsg.messageId : undefined;
      await gmailApi.sendReply(
        email.threadId,
        toAddr,
        email.subject.startsWith('Re:') ? email.subject : `Re: ${email.subject}`,
        replyText,
        inReplyTo,
        inReplyTo,
      );
      setSent(true);
      setTimeout(() => onClose(), 1200);
    } catch (err) {
      console.error('Failed to send reply:', err);
      setSending(false);
    }
  }

  function handleOverlayClick(e) {
    if (e.target === e.currentTarget) onClose();
  }

  return (
    <div className="email-modal-overlay" onClick={handleOverlayClick}>
      <div className="email-modal">
        <div className="email-modal-header">
          <div className="email-modal-header-main">
            <h3 className="email-modal-subject">{email.subject}</h3>
            <div className="email-modal-sender-line">
              <span className="email-modal-sender">
                {email.from.name || email.from.email}
              </span>
              {email.from.name && (
                <span className="email-modal-sender-email">&lt;{email.from.email}&gt;</span>
              )}
              <span className="email-modal-sender-date">{formatDate(email.date)}</span>
            </div>
          </div>
          <button className="email-modal-close" onClick={onClose}>&times;</button>
        </div>

        <div className="email-modal-thread">
          {thread && thread.length > 0 ? (
            thread.map((msg, i) => (
              <div key={msg.id} className={`email-modal-message ${i === thread.length - 1 ? 'email-modal-message--latest' : ''}`}>
                <div className="email-modal-msg-header">
                  <span className="email-modal-msg-from">
                    {msg.from.name || msg.from.email}
                  </span>
                  <span className="email-modal-msg-date">{formatDate(msg.date)}</span>
                </div>
                {msg.bodyHtml ? (
                  <div
                    className="email-modal-msg-body"
                    dangerouslySetInnerHTML={{ __html: msg.bodyHtml }}
                  />
                ) : (
                  <pre className="email-modal-msg-body email-modal-msg-body--plain">{msg.body}</pre>
                )}
              </div>
            ))
          ) : (
            // While loading, show the snippet we already have
            <div className="email-modal-message email-modal-message--latest">
              <p className="email-modal-msg-body email-modal-msg-body--plain">
                {email.snippet}
              </p>
              {threadLoading && (
                <p className="email-modal-loading-inline">loading full thread…</p>
              )}
            </div>
          )}
        </div>

        <div className="email-modal-reply">
          {sent ? (
            <p className="email-modal-sent">Sent!</p>
          ) : showReply ? (
            <>
              <textarea
                ref={replyRef}
                className="email-modal-textarea"
                placeholder="Write your reply…"
                value={replyText}
                onChange={e => setReplyText(e.target.value)}
                rows={4}
              />
              <button
                className="email-modal-send"
                onClick={handleSend}
                disabled={!replyText.trim() || sending}
              >
                {sending ? 'Sending…' : 'Send'}
              </button>
            </>
          ) : (
            <button
              className="email-modal-reply-btn"
              onClick={() => setShowReply(true)}
            >
              ↩ Reply
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
