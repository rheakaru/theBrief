import { useState, useRef } from 'react';
import { api } from '../api.js';

const FIXED_TABS = [
  { key: 'world', label: 'World' },
  { key: 'national', label: null }, // dynamic — uses userCountry prop
  { key: 'state', label: 'State' },
  { key: 'local', label: 'Local' },
];

const MAX_INTERESTS = 3;

export default function TabBar({ activeTab, interests, authed, onTabChange, onInterestsChange, onAuthRequired, userCountry }) {
  const [hoveredInterest, setHoveredInterest] = useState(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);

  function handleTabClick(key) {
    onTabChange(key);
  }

  async function handleDelete(e, position) {
    e.stopPropagation();
    try {
      await api.deleteInterest(position);
      const updated = await api.getInterests();
      onInterestsChange(Array.isArray(updated) ? updated : updated.interests || []);
    } catch (_) {}
  }

  async function handleAdd() {
    const topic = draft.trim();
    if (!topic) { setAdding(false); return; }
    setSaving(true);
    try {
      await api.addInterest(topic, topic, interests.length);
      const updated = await api.getInterests();
      onInterestsChange(Array.isArray(updated) ? updated : updated.interests || []);
      setDraft('');
      setAdding(false);
    } catch (_) {
    } finally {
      setSaving(false);
    }
  }

  function handleAddClick() {
    if (!authed) { onAuthRequired('interest'); return; }
    setAdding(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter') handleAdd();
    if (e.key === 'Escape') { setAdding(false); setDraft(''); }
  }

  return (
    <div className="tab-bar">
      <div className="tab-bar-row">
        {FIXED_TABS.map(tab => (
          <button
            key={tab.key}
            className={`tab-btn${activeTab === tab.key ? ' active' : ''}`}
            onClick={() => handleTabClick(tab.key)}
          >
            {tab.key === 'national' ? (userCountry || 'National') : tab.label}
          </button>
        ))}

        {interests.map((interest) => (
          <button
            key={interest.topic}
            className={`tab-btn tab-btn-interest${activeTab === interest.topic ? ' active' : ''}`}
            onClick={() => handleTabClick(interest.topic)}
            onMouseEnter={() => setHoveredInterest(interest.topic)}
            onMouseLeave={() => setHoveredInterest(null)}
          >
            {interest.display_label || interest.topic}
            {hoveredInterest === interest.topic && (
              <span
                className="interest-tab-remove"
                onClick={(e) => handleDelete(e, interest.position)}
                title="remove topic"
              >
                ×
              </span>
            )}
          </button>
        ))}

        {interests.length < MAX_INTERESTS && !adding && (
          <button id="tour-add-topic" className="tab-btn tab-add-btn" onClick={handleAddClick} title="Add a topic">
            + add topic
          </button>
        )}

        {adding && (
          <div className="tab-add-input-wrap">
            <input
              ref={inputRef}
              className="tab-add-input"
              type="text"
              placeholder="e.g. climate, AI…"
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={saving}
            />
            <button className="tab-add-confirm" onClick={handleAdd} disabled={saving || !draft.trim()}>
              {saving ? '…' : '↵'}
            </button>
            <button className="tab-add-cancel" onClick={() => { setAdding(false); setDraft(''); }}>×</button>
          </div>
        )}
      </div>
    </div>
  );
}
