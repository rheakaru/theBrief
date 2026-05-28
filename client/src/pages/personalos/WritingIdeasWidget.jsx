import { useState, useEffect } from 'react';
import { api } from '../../api.js';

export default function WritingIdeasWidget() {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [recentCount, setRecentCount] = useState(null);
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    api.getWritingIdeas()
      .then(data => setRecentCount((data.entries || []).length))
      .catch(() => setRecentCount(0));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      await api.addWritingIdea(trimmed);
      setText('');
      setRecentCount((c) => (c == null ? 1 : c + 1));
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1500);
    } catch (err) {
      console.error('writing idea failed:', err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="writing-ideas-widget">
      <form className="writing-ideas-input-row" onSubmit={handleSubmit}>
        <input
          className="writing-ideas-input"
          type="text"
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={savedFlash ? 'logged ✓' : 'capture an idea…'}
          disabled={saving}
        />
        <button className="writing-ideas-add" type="submit" disabled={saving || !text.trim()}>
          +
        </button>
      </form>

      <a className="writing-ideas-log-link" href="/personalos/writing-ideas">
        view log
        {recentCount != null && (
          <span className="writing-ideas-count">{recentCount}</span>
        )}
        →
      </a>
    </div>
  );
}
