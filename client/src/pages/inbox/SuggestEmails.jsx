import { useState, useEffect, useRef } from 'react';
import { gmailApi } from './inboxApi.js';

export default function SuggestEmails({ onBack }) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [composing, setComposing] = useState(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(new Set());

  // About-me state
  const [aboutMe, setAboutMe] = useState('');
  const [aboutMeLoading, setAboutMeLoading] = useState(true);
  const [aboutMeSaving, setAboutMeSaving] = useState(false);
  const [aboutMeSaved, setAboutMeSaved] = useState(false);
  const [aboutMeOpen, setAboutMeOpen] = useState(false);
  const saveTimeout = useRef(null);

  // Load about-me on mount
  useEffect(() => {
    gmailApi.getAboutMe()
      .then(res => {
        setAboutMe(res.text || '');
        if (!res.text) setAboutMeOpen(true); // prompt user to fill in
      })
      .catch(() => {})
      .finally(() => setAboutMeLoading(false));
  }, []);

  function handleAboutMeChange(e) {
    const val = e.target.value;
    setAboutMe(val);
    setAboutMeSaved(false);
    // Auto-save after 1s of no typing
    clearTimeout(saveTimeout.current);
    saveTimeout.current = setTimeout(() => {
      setAboutMeSaving(true);
      gmailApi.saveAboutMe(val)
        .then(() => { setAboutMeSaved(true); })
        .catch(() => {})
        .finally(() => setAboutMeSaving(false));
    }, 1000);
  }

  async function handleGenerate() {
    setLoading(true);
    setError('');
    setData(null);
    try {
      const result = await gmailApi.suggestEmails();
      setData(result);
    } catch (err) {
      setError(err.message || 'Failed to generate suggestions');
    } finally {
      setLoading(false);
    }
  }

  function extractEmail(recipient) {
    const m = (recipient || '').match(/<(.+?)>/);
    return m ? m[1] : (recipient || '').trim();
  }

  async function handleSend(idx) {
    const s = data.suggestions[idx];
    const to = extractEmail(s.recipient);
    if (!to || !to.includes('@')) {
      alert('No valid email address for this suggestion. Please find one and send manually.');
      return;
    }
    setSending(true);
    try {
      await gmailApi.sendReply(null, to, s.subject, s.body);
      setSent(prev => new Set([...prev, idx]));
      setComposing(null);
    } catch (err) {
      alert('Failed to send: ' + err.message);
    } finally {
      setSending(false);
    }
  }

  function updateField(idx, field, value) {
    setData(prev => {
      const next = { ...prev, suggestions: [...prev.suggestions] };
      next.suggestions[idx] = { ...next.suggestions[idx], [field]: value };
      return next;
    });
  }

  return (
    <div className="bucket-view">
      <div className="bucket-view-header">
        <button className="bucket-view-back" onClick={onBack}>&larr;</button>
        <h2 className="bucket-view-title">Emails you should send</h2>
      </div>

      {/* About me context box */}
      {!aboutMeLoading && (
        <div className="about-me-section">
          <button
            className="about-me-toggle"
            onClick={() => setAboutMeOpen(!aboutMeOpen)}
          >
            <span className="about-me-toggle-label">
              {aboutMe ? 'Your context' : 'Add context about yourself'}
            </span>
            <span className="about-me-toggle-status">
              {aboutMeSaving ? 'saving…' : aboutMeSaved ? 'saved' : ''}
            </span>
            <span className="about-me-toggle-arrow">{aboutMeOpen ? '▾' : '▸'}</span>
          </button>
          {aboutMeOpen && (
            <div className="about-me-editor">
              <p className="about-me-hint">
                Paste what Claude knows about you — go to claude.ai → Settings → "Personalization" → copy the text. This gives the AI much better context for suggesting emails.
              </p>
              <textarea
                className="about-me-textarea"
                value={aboutMe}
                onChange={handleAboutMeChange}
                placeholder={"Paste your Claude 'about me' context here…\n\nExample:\n- I run a flower company called Hoovu/Rosebazaar\n- I'm interested in light art, AI policy, and sustainable agriculture\n- I'm based in Bengaluru\n- I recently started a project called The Chapel…"}
                rows={8}
              />
            </div>
          )}
        </div>
      )}

      {/* Generate button */}
      {!data && !loading && (
        <div className="suggest-generate">
          <button
            className="suggest-generate-btn"
            onClick={handleGenerate}
          >
            Generate suggestions
          </button>
        </div>
      )}

      {loading && (
        <p className="suggest-loading">Thinking about what you've been up to…</p>
      )}

      {error && (
        <p className="suggest-error">{error}</p>
      )}

      {data && !loading && (
        <>
          {data.insights && data.insights.length > 0 && (
            <div className="suggest-insights">
              <h3 className="suggest-section-title">Things I know about you recently</h3>
              <ul className="suggest-insights-list">
                {data.insights.map((ins, i) => (
                  <li key={i} className="suggest-insight">{ins}</li>
                ))}
              </ul>
            </div>
          )}

          {data.suggestions && data.suggestions.length > 0 && (
            <div className="suggest-suggestions">
              <h3 className="suggest-section-title">Suggested emails</h3>
              {data.suggestions.map((s, i) => (
                <div key={i} className="suggest-card">
                  <div className="suggest-card-recipient">
                    <strong>To:</strong> {s.recipient}
                  </div>
                  {s.recipientContext && (
                    <p className="suggest-card-context">{s.recipientContext}</p>
                  )}
                  {composing === i ? (
                    <>
                      <input
                        className="suggest-input"
                        value={s.subject}
                        onChange={(e) => updateField(i, 'subject', e.target.value)}
                        placeholder="Subject"
                      />
                      <textarea
                        className="suggest-textarea"
                        value={s.body}
                        onChange={(e) => updateField(i, 'body', e.target.value)}
                        rows={8}
                      />
                      <div className="suggest-card-actions">
                        <button
                          className="suggest-send-btn"
                          onClick={() => handleSend(i)}
                          disabled={sending}
                        >
                          {sending ? 'Sending…' : 'Send'}
                        </button>
                        <button
                          className="suggest-cancel-btn"
                          onClick={() => setComposing(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : sent.has(i) ? (
                    <p className="suggest-sent">Sent ✓</p>
                  ) : (
                    <>
                      <p className="suggest-card-subject"><strong>{s.subject}</strong></p>
                      <pre className="suggest-card-body">{s.body}</pre>
                      <button
                        className="suggest-edit-btn"
                        onClick={() => setComposing(i)}
                      >
                        Edit &amp; send
                      </button>
                    </>
                  )}
                </div>
              ))}

              <button
                className="suggest-regenerate-btn"
                onClick={handleGenerate}
                disabled={loading}
              >
                Regenerate suggestions
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
