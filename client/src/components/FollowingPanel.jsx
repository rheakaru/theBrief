import { useState, useEffect, useRef } from 'react';
import { api } from '../api.js';

function timeAgo(isoString) {
  if (!isoString) return '';
  const diff = Date.now() - new Date(isoString).getTime();
  const h = Math.floor(diff / 3600000);
  const m = Math.floor(diff / 60000);
  if (h >= 24) return `${Math.floor(h / 24)}d ago`;
  if (h > 0) return `${h}h ago`;
  if (m > 0) return `${m}m ago`;
  return 'just now';
}

function FollowItem({ item, onUnfollow }) {
  const [open, setOpen] = useState(false);
  const [articles, setArticles] = useState(null);
  const [updatesLoading, setUpdatesLoading] = useState(false);

  async function handleToggle() {
    const next = !open;
    setOpen(next);
    if (next && articles === null) {
      setUpdatesLoading(true);
      try {
        const result = await api.getFollowingUpdates(item.id);
        setArticles(result.articles || []);
      } catch (_) {
        setArticles([]);
      } finally {
        setUpdatesLoading(false);
      }
    }
  }

  async function handleUnfollow(e) {
    e.stopPropagation();
    try {
      await api.unfollowStory(item.id);
      onUnfollow(item.id);
    } catch (_) {}
  }

  return (
    <div className="fp-item">
      <div className="fp-item-header">
        <button className="fp-lead-btn" onClick={handleToggle}>
          {item.lead}
        </button>
        <button className="fp-unfollow" onClick={handleUnfollow} title="unfollow">★</button>
      </div>
      {open && (
        <div className="fp-updates-wrap">
          {updatesLoading ? (
            <p className="fp-no-updates">finding updates…</p>
          ) : articles && articles.length > 0 ? (
            <ul className="fp-updates">
              {articles.slice(0, 4).map((a, i) => (
                <li key={i} className="fp-update-item">
                  <a href={a.url} target="_blank" rel="noopener noreferrer" className="fp-update-link">
                    {a.title}
                  </a>
                  <span className="fp-update-meta">
                    {a.source}{a.publishedAt ? ` · ${timeAgo(a.publishedAt)}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="fp-no-updates">no recent updates found</p>
          )}
        </div>
      )}
    </div>
  );
}

function StorySearch({ onFollowed }) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [candidates, setCandidates] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [followedUrls, setFollowedUrls] = useState(new Set());
  const inputRef = useRef(null);

  async function handleSearch(e) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setCandidates(null);
    try {
      const result = await api.searchStoryToFollow(query.trim());
      setCandidates(result.articles || []);
      setSearchQuery(result.searchQuery || '');
    } catch (_) {
      setCandidates([]);
    } finally {
      setSearching(false);
    }
  }

  async function handleFollow(article) {
    const storyKey = 'search-' + encodeURIComponent(article.url).slice(0, 80);
    try {
      const result = await api.followStory(storyKey, article.title, article.description || '');
      setFollowedUrls(prev => new Set([...prev, article.url]));
      onFollowed({ id: result.id, lead: article.title, followed_at: Date.now() });
    } catch (_) {}
  }

  function handleClear() {
    setCandidates(null);
    setQuery('');
    setSearchQuery('');
    inputRef.current?.focus();
  }

  return (
    <div className="fp-search-wrap">
      <form className="fp-search-form" onSubmit={handleSearch}>
        <input
          ref={inputRef}
          className="fp-search-input"
          type="text"
          placeholder="e.g. Gaza ceasefire talks"
          value={query}
          onChange={e => setQuery(e.target.value)}
          disabled={searching}
        />
        <button className="fp-search-btn" type="submit" disabled={searching || !query.trim()}>
          {searching ? '…' : 'Search'}
        </button>
      </form>

      {searching && <p className="fp-no-updates">searching for stories…</p>}

      {candidates !== null && (
        <div className="fp-candidates">
          {searchQuery && (
            <p className="fp-search-meta">
              Results for: <em>{searchQuery}</em>
            </p>
          )}
          {candidates.length === 0 ? (
            <p className="fp-no-updates">no matching stories found — try different words</p>
          ) : (
            candidates.map((a, i) => {
              const alreadyFollowed = followedUrls.has(a.url);
              return (
                <div key={i} className="fp-candidate">
                  <div className="fp-candidate-title">
                    <a href={a.url} target="_blank" rel="noopener noreferrer">{a.title}</a>
                  </div>
                  <div className="fp-candidate-meta">
                    {a.source}{a.publishedAt ? ` · ${timeAgo(a.publishedAt)}` : ''}
                  </div>
                  <button
                    className={`fp-candidate-follow ${alreadyFollowed ? 'followed' : ''}`}
                    onClick={() => handleFollow(a)}
                    disabled={alreadyFollowed}
                    type="button"
                  >
                    {alreadyFollowed ? '★ following' : '☆ follow this'}
                  </button>
                </div>
              );
            })
          )}
          <button className="fp-search-clear" onClick={handleClear} type="button">
            ← new search
          </button>
        </div>
      )}
    </div>
  );
}

export default function FollowingPanel({ show, onClose, onOpen }) {
  const [followed, setFollowed] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    api.getFollowing()
      .then(data => {
        if (!cancelled) setFollowed(data.followed || []);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  function handleUnfollow(id) {
    setFollowed(prev => prev.filter(f => f.id !== id));
  }

  function handleNewFollow(item) {
    setFollowed(prev => {
      if (prev.some(f => f.id === item.id)) return prev;
      return [item, ...prev];
    });
  }

  const isEmpty = !loading && !error && followed.length === 0;

  return (
    <div className="learned-panel-wrapper">
      {!show && (
        <button
          className="learned-panel-tab"
          onClick={onOpen}
          title="Show followed stories"
          type="button"
        >
          Following
        </button>
      )}
      <div className={`learned-panel ${show ? 'visible' : 'hidden'}`}>
        <div className="learned-panel-header">
          <span>Following</span>
          <button className="learned-panel-close" onClick={onClose} type="button">×</button>
        </div>

        <StorySearch onFollowed={handleNewFollow} />

        {loading ? (
          <p className="learned-empty">loading…</p>
        ) : error ? (
          <p className="learned-empty">couldn't load — try refreshing</p>
        ) : isEmpty ? (
          <p className="learned-empty">
            No stories followed yet. Click ☆ follow on any story to track it here.
          </p>
        ) : (
          <div className="fp-list">
            {followed.map(item => (
              <FollowItem key={item.id} item={item} onUnfollow={handleUnfollow} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
