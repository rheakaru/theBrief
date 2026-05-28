import { useState, useEffect } from 'react';
import Story from './Story.jsx';
import { trackEvent } from '../analytics.js';

export default function StoryList({ stories, learnedToday, onConceptLearned, followMap, onFollow, onUnfollow, authed, onAuthRequired, tourStep, onTourAdvance, onStoryOpen, onQuestionAsked }) {
  const [openIndex, setOpenIndex] = useState(null);

  useEffect(() => { setOpenIndex(null); }, [stories]);

  if (!stories || stories.length === 0) {
    return (
      <div className="loading-stories" style={{ marginTop: '24px' }}>
        no stories available
      </div>
    );
  }

  return (
    <ol className="story-list">
      {stories.map((story, index) => {
        const isOpen = openIndex === index;
        return (
          <li key={story.key || index}>
            <button
              id={index === 0 ? 'tour-story-0' : undefined}
              className="lead-btn"
              onClick={() => {
                const next = openIndex === index ? null : index;
                if (next !== null) {
                  trackEvent('story_open', { story_lead: story.lead });
                  if (onStoryOpen) onStoryOpen(story.key);
                }
                setOpenIndex(next);
                if (next === 0 && tourStep === 2 && onTourAdvance) onTourAdvance();
              }}
            >
              {story.lead}
            </button>
            {isOpen && (
              <Story
                story={story}
                learnedToday={learnedToday}
                onConceptLearned={onConceptLearned}
                followId={followMap?.[story.key] || null}
                onFollow={onFollow}
                onUnfollow={onUnfollow}
                authed={authed}
                onAuthRequired={onAuthRequired}
                tourStep={tourStep}
                onTourAdvance={onTourAdvance}
                onQuestionAsked={onQuestionAsked}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
