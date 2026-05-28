import { useState } from 'react';
import { api } from '../../api.js';

export default function CheckinWidget() {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      await api.addCheckin(trimmed);
      setText('');
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1500);
    } catch (err) {
      console.error('check-in failed:', err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="checkin-widget" onSubmit={handleSubmit}>
      <input
        className="checkin-input"
        type="text"
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder={savedFlash ? 'logged ✓' : 'how are you feeling?'}
        disabled={saving}
        aria-label="Daily check-in"
      />
      <a
        className="checkin-log-link"
        href="/personalos/checkins"
        title="View check-in heatmap"
        aria-label="View check-in log"
      >
        ▦
      </a>
    </form>
  );
}
