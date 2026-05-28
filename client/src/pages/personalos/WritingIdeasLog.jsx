import { useEffect, useState } from 'react';
import { api } from '../../api.js';

function formatDate(ts) {
  const d = new Date(ts);
  const now = new Date();
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit',
  });
}

export default function WritingIdeasLog() {
  const [entries, setEntries] = useState(null);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getWritingIdeas()
      .then(data => setEntries(data.entries || []))
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, []);

  async function handleAdd(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      const saved = await api.addWritingIdea(trimmed);
      setEntries(prev => [saved, ...(prev || [])]);
      setText('');
    } catch (err) {
      alert('Failed to save: ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this idea?')) return;
    const prev = entries;
    setEntries(entries.filter(e => e.id !== id));
    try { await api.deleteWritingIdea(id); }
    catch { setEntries(prev); }
  }

  return (
    <div className="writing-ideas-log-page">
      <header className="writing-ideas-log-header">
        <div>
          <h1 className="writing-ideas-log-title">Writing ideas</h1>
          <p className="writing-ideas-log-subtitle">
            Catch ideas as they pass. Newest first.
          </p>
        </div>
        <a className="writing-ideas-log-back" href="/personalos">← back to personalOS</a>
      </header>

      <form className="writing-ideas-log-form" onSubmit={handleAdd}>
        <input
          className="writing-ideas-log-input"
          type="text"
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="What's the idea?"
          disabled={saving}
          autoFocus
        />
        <button
          type="submit"
          className="writing-ideas-log-submit"
          disabled={saving || !text.trim()}
        >
          {saving ? 'saving…' : 'add'}
        </button>
      </form>

      {loading ? (
        <p className="writing-ideas-log-loading">Loading…</p>
      ) : entries.length === 0 ? (
        <p className="writing-ideas-log-empty">No ideas logged yet.</p>
      ) : (
        <ul className="writing-ideas-log-list">
          {entries.map(entry => (
            <li key={entry.id} className="writing-ideas-log-entry">
              <div className="writing-ideas-log-entry-meta">
                <span className="writing-ideas-log-date">{formatDate(entry.created_at)}</span>
                <span className="writing-ideas-log-time">{formatTime(entry.created_at)}</span>
              </div>
              <p className="writing-ideas-log-text">{entry.text}</p>
              <button
                className="writing-ideas-log-delete"
                onClick={() => handleDelete(entry.id)}
                title="Delete"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
