import { useState, useEffect, useRef } from 'react';
import Chip from './Chip.jsx';
import MarginNote from './MarginNote.jsx';
import TourTooltip from './TourTooltip.jsx';
import { api } from '../api.js';
import { trackEvent } from '../analytics.js';

function parseParagraphWithChips(text, chips, learnedToday, onConceptLearned) {
  if (!chips || chips.length === 0) return [text];

  const sortedChips = [...chips].sort((a, b) => b.label.length - a.label.length);
  const usedLabels = new Set();
  let segments = [text];

  for (const chip of sortedChips) {
    const newSegments = [];
    for (const seg of segments) {
      if (typeof seg !== 'string') { newSegments.push(seg); continue; }
      const parts = seg.split(chip.label);
      if (parts.length === 1) { newSegments.push(seg); continue; }
      parts.forEach((part, i) => {
        if (part) newSegments.push(part);
        if (i < parts.length - 1) {
          if (!usedLabels.has(chip.label)) {
            newSegments.push({ chipData: chip });
            usedLabels.add(chip.label);
          } else {
            newSegments.push(chip.label);
          }
        }
      });
    }
    segments = newSegments;
  }

  const learnedKeys = new Set(learnedToday.map(c => c.concept_key || c.conceptKey));
  return segments.map((seg, i) => {
    if (typeof seg === 'string') return seg;
    const chip = seg.chipData;
    const isKnown = learnedKeys.has(chip.key);
    return (
      <Chip
        key={`${chip.key}-${i}`}
        conceptKey={chip.key}
        label={chip.label}
        type={chip.type}
        short={chip.short}
        long={chip.long}
        isKnown={isKnown}
        onConceptLearned={onConceptLearned}
      />
    );
  });
}

const STORY_TOUR_STEPS = [
  { targetId: 'tour-story-actions', title: 'Follow · Context · Sources', body: 'Follow to track updates, ask why it matters, or find the original sources.' },
  { targetId: 'tour-story-chips',   title: 'Tap highlighted terms',      body: 'Any highlighted word or name gives you a quick explanation.' },
  { targetId: 'tour-ask-claude',    title: 'Ask Claude anything',        body: 'Have a question? Type it here and get an instant AI answer.' },
];

export default function Story({ story, learnedToday, onConceptLearned, followId, onFollow, onUnfollow, authed, onAuthRequired, tourStep, onTourAdvance, onQuestionAsked }) {
  const chips = story.chips || [];

  // Snapshot learnedToday at mount — only concepts learned from OTHER stories count as "connected".
  // Anything learned by clicking chips in this story won't appear here.
  const priorLearnedKeys = useRef(new Set(learnedToday.map(c => c.concept_key || c.conceptKey)));
  const connectedChips = chips.filter(c => priorLearnedKeys.current.has(c.key));

  const [followLoading, setFollowLoading] = useState(false);
  const [whyAnswer, setWhyAnswer] = useState(null);
  const [whyLoading, setWhyLoading] = useState(false);
  const [sources, setSources] = useState(null);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  // qa-only notes passed down to MarginNote
  const [qaNotes, setQaNotes] = useState(null);

  const isFollowing = !!followId;

  // On mount (or story change): load notes, restore any saved "why" answer
  useEffect(() => {
    setWhyAnswer(null);
    setWhyLoading(false);
    setSources(null);
    setSourcesOpen(false);
    setQaNotes(null);

    if (!authed) { setQaNotes([]); return; }
    api.getNotes(story.key).then(data => {
      const all = Array.isArray(data) ? data : [];
      // Filter to notes that belong to THIS story (match by lead if available)
      const forThisStory = all.filter(n => !n.story_lead || n.story_lead === story.lead);

      // Restore saved "why" answer
      const whyNote = forThisStory.find(n => n.type === 'why');
      if (whyNote) setWhyAnswer(whyNote.answer);

      // Only pass qa-type notes to MarginNote
      setQaNotes(forThisStory.filter(n => n.type === 'qa'));
    }).catch(() => setQaNotes([]));
  }, [story.key, story.lead]);

  async function handleFollow() {
    if (!authed) { onAuthRequired('follow'); return; }
    setFollowLoading(true);
    try {
      if (isFollowing) {
        await api.unfollowStory(followId);
        onUnfollow(story.key);
      } else {
        const result = await api.followStory(story.key, story.lead, story.paragraph);
        onFollow(story.key, result.id);
        trackEvent('story_follow', { story_lead: story.lead });
      }
    } catch (_) {
    } finally {
      setFollowLoading(false);
    }
  }

  async function handleWhyImportant() {
    if (!authed) { onAuthRequired('question'); return; }
    if (whyAnswer || whyLoading) return;
    setWhyLoading(true);
    try {
      const result = await api.postNote(
        story.key,
        'Why is this story important and what broader impact could it have?',
        'why'
      );
      setWhyAnswer(result.answer);
    } catch (_) {
      setWhyAnswer('Could not load answer — try again.');
    } finally {
      setWhyLoading(false);
    }
  }

  async function handleSources() {
    if (sourcesOpen) { setSourcesOpen(false); return; }
    setSourcesOpen(true);
    if (sources !== null) return;
    setSourcesLoading(true);
    try {
      const result = await api.getSources(story.lead);
      const gnewsArticles = result.articles || [];
      const original = story.url ? [{
        title: story.lead,
        url: story.url,
        source: story.source || 'Original source',
      }] : [];
      const deduped = gnewsArticles.filter(a => a.url !== story.url);
      setSources([...original, ...deduped]);
    } catch (_) {
      setSources(story.url ? [{ title: story.lead, url: story.url, source: story.source || '' }] : []);
    } finally {
      setSourcesLoading(false);
    }
  }

  const paragraphSegments = parseParagraphWithChips(
    story.paragraph || '',
    chips,
    learnedToday,
    onConceptLearned
  );

  return (
    <div className="story-expanded">
      <p id="tour-story-chips" className="story-paragraph">{paragraphSegments}</p>

      {connectedChips.length > 0 && (
        <div className="story-connections">
          ↩ connects to what you&apos;ve learned:{' '}
          {connectedChips.map((chip, i) => (
            <span key={chip.key}>
              <Chip
                conceptKey={chip.key}
                label={chip.label}
                type={chip.type}
                short={chip.short}
                long={chip.long}
                isKnown={true}
                onConceptLearned={onConceptLearned}
              />
              {i < connectedChips.length - 1 ? ' ' : ''}
            </span>
          ))}
        </div>
      )}

      {/* Action bar */}
      <div id="tour-story-actions" className="story-actions">
        <button
          className={`story-action-btn${isFollowing ? ' story-action-active' : ''}`}
          onClick={handleFollow}
          disabled={followLoading}
          title={isFollowing ? 'unfollow story' : 'follow story'}
        >
          {isFollowing ? '★ following' : '☆ follow'}
        </button>
        <button
          className={`story-action-btn${whyAnswer ? ' story-action-active' : ''}`}
          onClick={handleWhyImportant}
          disabled={whyLoading || !!whyAnswer}
          title="ask why this matters"
        >
          {whyLoading ? 'thinking…' : 'why does this matter?'}
        </button>
        <button
          className={`story-action-btn${sourcesOpen ? ' story-action-active' : ''}`}
          onClick={handleSources}
          title="find sources"
        >
          {sourcesOpen ? '↑ sources' : '→ sources'}
        </button>
      </div>

      {/* Why important answer */}
      {whyAnswer && (
        <div className="story-why-answer">{whyAnswer}</div>
      )}

      {/* Sources panel */}
      {sourcesOpen && (
        <div className="story-sources">
          {sourcesLoading ? (
            <div className="story-sources-loading">finding sources…</div>
          ) : sources && sources.length > 0 ? (
            <ul className="story-sources-list">
              {sources.map((a, i) => (
                <li key={i} className="story-source-item">
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="story-source-link"
                  >
                    {a.title}
                  </a>
                  <span className="story-source-name">{a.source}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="story-sources-loading">no sources found</div>
          )}
        </div>
      )}

      <MarginNote
        storyKey={story.key}
        storyLead={story.lead}
        initialNotes={qaNotes}
        onNoteAdded={note => setQaNotes(prev => [...(prev || []), note])}
        authed={authed}
        onAuthRequired={onAuthRequired}
        onQuestionAsked={onQuestionAsked}
      />

      {tourStep >= 3 && tourStep <= 5 && (() => {
        const stepDef = STORY_TOUR_STEPS[tourStep - 3];
        return (
          <TourTooltip
            key={tourStep}
            targetId={stepDef.targetId}
            title={stepDef.title}
            body={stepDef.body}
            step={tourStep + 1}
            total={6}
            onNext={onTourAdvance}
            onSkip={onTourAdvance ? () => onTourAdvance('skip') : undefined}
            isLast={tourStep === 5}
          />
        );
      })()}
    </div>
  );
}
