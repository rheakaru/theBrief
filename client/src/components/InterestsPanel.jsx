import { useState } from 'react';
import { api } from '../api.js';

const MAX_SLOTS = 3;

export default function InterestsPanel({ interests, onInterestsChange }) {
  const filledCount = interests.length;
  const emptyCount = MAX_SLOTS - filledCount;
  const [drafts, setDrafts] = useState(['', '', '']);
  const [loading, setLoading] = useState(false);

  const hasDraft = drafts.slice(0, emptyCount).some(v => v.trim());

  function setDraft(i, val) {
    setDrafts(d => { const n = [...d]; n[i] = val; return n; });
  }

  async function handleSave() {
    const toAdd = drafts
      .slice(0, emptyCount)
      .map(v => v.trim())
      .filter(Boolean);
    if (!toAdd.length) return;
    setLoading(true);
    try {
      for (let i = 0; i < toAdd.length; i++) {
        await api.addInterest(toAdd[i], toAdd[i], filledCount + i);
      }
      const data = await api.getInterests();
      onInterestsChange(data.interests || []);
      setDrafts(['', '', '']);
    } catch (_) {
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(pos) {
    setLoading(true);
    try {
      await api.deleteInterest(pos);
      const data = await api.getInterests();
      onInterestsChange(data.interests || []);
    } catch (_) {
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="interests-panel">
      <div className="interests-panel-inner">
        <div className="interests-label">your topics · up to {MAX_SLOTS}</div>
        <div className="interests-slots">
          {interests.map((slot, i) => (
            <div className="interest-slot" key={i}>
              <span className="interest-filled">{slot.display_label || slot.topic}</span>
              <button
                className="interest-delete-btn"
                onClick={() => handleDelete(i)}
                disabled={loading}
                title="remove"
              >
                ×
              </button>
            </div>
          ))}
          {Array.from({ length: emptyCount }, (_, i) => (
            <div className="interest-slot" key={`draft-${i}`}>
              <input
                className="interest-slot-input"
                type="text"
                placeholder={i === 0 ? 'e.g. climate, AI, startups…' : 'another topic…'}
                value={drafts[i]}
                onChange={e => setDraft(i, e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleSave(); }}
                disabled={loading}
              />
            </div>
          ))}
        </div>
        {emptyCount > 0 && (
          <button
            className="interests-save-btn"
            onClick={handleSave}
            disabled={loading || !hasDraft}
          >
            {loading ? 'saving…' : 'add to my feed →'}
          </button>
        )}
      </div>
    </div>
  );
}
