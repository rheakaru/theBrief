import { useState, useRef } from 'react';
import { api } from '../api.js';

export default function MarginNote({ storyKey, storyLead, initialNotes, onNoteAdded, authed, onAuthRequired, onQuestionAsked }) {
  // Use initialNotes when provided (loaded by Story); fall back to empty until ready
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [blockedMsg, setBlockedMsg] = useState(null);
  const textareaRef = useRef(null);

  const notes = initialNotes || [];

  async function handleSubmit() {
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    if (!authed) { onAuthRequired('question'); return; }
    setSubmitting(true);
    setBlockedMsg(null);
    try {
      const result = await api.postNote(storyKey, trimmed);
      if (result.blocked) {
        setBlockedMsg(result.message);
        return;
      }
      if (onQuestionAsked) onQuestionAsked();
      setText('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      if (onNoteAdded) onNoteAdded(result);
    } catch (_) {
    } finally {
      setSubmitting(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === 'Escape') {
      setText('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }
  }

  function handleInput(e) {
    setText(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = e.target.scrollHeight + 'px';
  }

  return (
    <div className="margin-note-section">
      {notes.length > 0 && (
        <div className="margin-notes-list">
          {notes.map((note, i) => (
            <div className="margin-note-item" key={note.id || i}>
              <div className="margin-qa-question">{note.content}</div>
              {note.answer && (
                <div className="margin-qa-answer">{note.answer}</div>
              )}
              {note.answer && <div className="margin-qa-label">↩ claude</div>}
            </div>
          ))}
        </div>
      )}
      <div className="margin-note-divider">{'─'.repeat(36)}</div>
      <div className="margin-note-input-row">
        <textarea
          id="tour-ask-claude"
          ref={textareaRef}
          className="margin-note-input"
          placeholder={authed ? 'ask anything about this story…' : 'log in to ask questions about this story…'}
          value={text}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          rows={1}
          disabled={submitting}
        />
        {text.trim() && !submitting && (
          <button className="margin-note-submit-btn" onClick={handleSubmit} title="Ask">
            ↵
          </button>
        )}
      </div>
      {submitting && (
        <div className="margin-note-thinking">thinking…</div>
      )}
      {blockedMsg && (
        <div className="margin-note-blocked">{blockedMsg}</div>
      )}
    </div>
  );
}
