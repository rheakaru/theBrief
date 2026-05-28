import { useState, useEffect } from 'react';
import { api } from '../api.js';

function FollowedItem({ item, onUnfollow }) {
  const [open, setOpen] = useState(false);
  const [updates, setUpdates] = useState(null);
  const [searchQuery, setSearchQuery] = useState(item.smart_query || null);
  const [loading, setLoading] = useState(false);
  const [unfollowLoading, setUnfollowLoading] = useState(false);

  async function handleOpen() {
    setOpen(v => !v);
    if (updates !== null) return;
    setLoading(true);
    try {
      const result = await api.getFollowingUpdates(item.id);
      setUpdates(result.articles || []);
      if (result.query) setSearchQuery(result.query);
    } catch (_) {
      setUpdates([]);
    } finally {
      setLoading(false);
    }
  }

  async function handleUnfollow(e) {
    e.stopPropagation();
    setUnfollowLoading(true);
    try {
      await api.unfollowStory(item.id);
      onUnfollow(item.story_key);
    } catch (_) {
      setUnfollowLoading(false);
    }
  }

  return (
    <li className="following-item">
      <div className="following-item-header">
        <button className="lead-btn" onClick={handleOpen}>
          {item.lead}
        </button>
        <button
          className="following-unfollow-btn"
          onClick={handleUnfollow}
          disabled={unfollowLoading}
          title="unfollow"
        >
          {unfollowLoading ? '…' : '★'}
        </button>
      </div>
      {open && (
        <div className="following-updates">
          {loading ? (
            <div className="following-updates-loading">finding updates…</div>
          ) : updates && updates.length > 0 ? (
            <>
              <div className="following-updates-label">
                tracking: <em>{searchQuery}</em>
              </div>
              <ul className="story-sources-list">
                {updates.map((a, i) => (
                  <li key={i} className="story-source-item">
                    <a href={a.url} target="_blank" rel="noopener noreferrer" className="story-source-link">
                      {a.title}
                    </a>
                    <span className="story-source-name">{a.source}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="following-updates-loading">no recent updates found</div>
          )}
        </div>
      )}
    </li>
  );
}

export default function FollowingList({ followMap, learnedToday, onConceptLearned, onFollow, onUnfollow }) {
  const [followed, setFollowed] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getFollowing()
      .then(data => setFollowed(data.followed || []))
      .catch(() => setFollowed([]))
      .finally(() => setLoading(false));
  }, []);

  function handleUnfollow(storyKey) {
    setFollowed(prev => prev.filter(f => f.story_key !== storyKey));
    onUnfollow(storyKey);
  }

  if (loading) return <div className="loading-stories">loading…</div>;

  if (!followed || followed.length === 0) {
    return (
      <div className="following-empty">
        <p>no stories followed yet.</p>
        <p>click <strong>☆ follow</strong> on any story to track it here.</p>
      </div>
    );
  }

  return (
    <ol className="story-list following-list">
      {followed.map(item => (
        <FollowedItem
          key={item.id}
          item={item}
          onUnfollow={handleUnfollow}
        />
      ))}
    </ol>
  );
}
