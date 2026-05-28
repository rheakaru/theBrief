import { useState, useRef, useEffect } from 'react';
import { api } from '../api.js';
import { trackEvent } from '../analytics.js';

async function fetchWikipediaImage(name) {
  try {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    return data.thumbnail?.source || null;
  } catch (_) {
    return null;
  }
}

export default function Chip({ conceptKey, label, type, short, long, isKnown, onConceptLearned }) {
  const [open, setOpen] = useState(false);
  const [showLong, setShowLong] = useState(false);
  const [contextData, setContextData] = useState(
    short ? { short, long } : null
  );
  const [loading, setLoading] = useState(false);
  const [imgSrc, setImgSrc] = useState(null);
  const popoverRef = useRef(null);
  const btnRef = useRef(null);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    function handleClick(e) {
      if (
        popoverRef.current && !popoverRef.current.contains(e.target) &&
        btnRef.current && !btnRef.current.contains(e.target)
      ) {
        setOpen(false);
        setShowLong(false);
      }
    }
    function handleKey(e) {
      if (e.key === 'Escape') { setOpen(false); setShowLong(false); }
    }
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  async function handleClick(e) {
    e.stopPropagation();

    if (open) {
      setOpen(false);
      setShowLong(false);
      return;
    }

    // Fetch context data if not yet loaded
    let data = contextData;
    if (!data) {
      setLoading(true);
      try {
        const fetched = await api.getContext(conceptKey, label);
        data = { short: fetched.short, long: fetched.long };
        setContextData(data);
      } catch (_) {
        data = { short: 'Could not load explanation.', long: '' };
        setContextData(data);
      } finally {
        setLoading(false);
      }
    }

    // Fetch Wikipedia image for people (lazy, don't block opening)
    if (type === 'person' && imgSrc === null) {
      fetchWikipediaImage(label).then(src => setImgSrc(src || ''));
    }

    setOpen(true);
    trackEvent('concept_open', { concept: label, type: type || 'unknown' });

    if (onConceptLearned && data) {
      onConceptLearned(conceptKey, label, data.short, data.long);
    }
  }

  let chipClass = 'chip-btn';
  if (isKnown) chipClass += ' known';
  else if (open) chipClass += ' open';

  return (
    <span className="chip">
      <button
        ref={btnRef}
        className={chipClass}
        onClick={handleClick}
        type="button"
      >
        {loading ? '…' : label}
      </button>
      {open && contextData && (
        <span className="chip-popover" ref={popoverRef}>
          {type === 'person' && imgSrc && (
            <img
              className="chip-person-img"
              src={imgSrc}
              alt={label}
            />
          )}
          <div className="chip-popover-short">{contextData.short}</div>
          {contextData.long && !showLong && (
            <button
              className="chip-more-btn"
              onClick={e => { e.stopPropagation(); setShowLong(true); }}
              type="button"
            >
              [+ more]
            </button>
          )}
          {showLong && contextData.long && (
            <div className="chip-popover-long">{contextData.long}</div>
          )}
        </span>
      )}
    </span>
  );
}
