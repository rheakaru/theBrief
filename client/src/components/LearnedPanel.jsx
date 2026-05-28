import { useEffect } from 'react';

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function LearnedPanel({ concepts, show, onClose, onOpen }) {
  // Close on Escape
  useEffect(() => {
    if (!show) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [show, onClose]);

  // Reverse chronological
  const sorted = [...(concepts || [])].reverse();

  return (
    <div className="learned-panel-wrapper">
      {/* Tab visible when panel is closed */}
      {!show && (
        <button
          className="learned-panel-tab"
          onClick={onOpen}
          title="Show learned concepts"
          type="button"
        >
          Learned today
        </button>
      )}
      <div className={`learned-panel ${show ? 'visible' : 'hidden'}`}>
        <div className="learned-panel-header">
          <span>Learned today</span>
          <button
            className="learned-panel-close"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>
        {sorted.length === 0 ? (
          <p className="learned-empty">Nothing yet — tap a term in a story to learn more.</p>
        ) : (
          <div>
            {sorted.map((concept, i) => (
              <div className="learned-concept-item" key={concept.concept_key || concept.conceptKey || i}>
                <div className="learned-concept-label">
                  {concept.label}
                </div>
                <div className="learned-concept-short">
                  {concept.short_explanation || concept.short}
                </div>
                {(concept.first_learned_at || concept.learnedAt) && (
                  <div className="learned-concept-time">
                    {formatTime(concept.first_learned_at || concept.learnedAt)}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
