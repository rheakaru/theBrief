import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../api.js';
import { trackEvent } from '../analytics.js';
import Masthead from '../components/Masthead.jsx';
import TabBar from '../components/TabBar.jsx';
import StoryList from '../components/StoryList.jsx';
import FollowingPanel from '../components/FollowingPanel.jsx';
import Toast from '../components/Toast.jsx';
import TourTooltip from '../components/TourTooltip.jsx';
import TourPrompt from '../components/TourPrompt.jsx';
import BriefedModal from '../components/BriefedModal.jsx';

const TOUR_STEPS = [
  { targetId: 'tour-location',  title: 'Set your location', body: 'Get local and state news from wherever you are.' },
  { targetId: 'tour-add-topic', title: 'Add custom topics',  body: 'Add tabs for topics you care about — climate, AI, sport, and more.' },
  { targetId: 'tour-story-0',   title: 'Open a story',       body: 'Click any headline to read a summary and dig deeper.' },
];

// ─── Anonymous local storage helpers ─────────────────────────────────────────

const LOCAL_LEARNED_KEY = 'brief_learned';

function getLocalLearnedToday() {
  try {
    const all = JSON.parse(localStorage.getItem(LOCAL_LEARNED_KEY) || '[]');
    const today = new Date().toISOString().slice(0, 10);
    return all.filter(c => (c.learnedAt || '').startsWith(today));
  } catch { return []; }
}

function saveLocalConcept(key, label, short, long) {
  try {
    const all = JSON.parse(localStorage.getItem(LOCAL_LEARNED_KEY) || '[]');
    if (all.find(c => c.concept_key === key || c.conceptKey === key)) return;
    all.push({ concept_key: key, conceptKey: key, label, short, long, learnedAt: new Date().toISOString() });
    localStorage.setItem(LOCAL_LEARNED_KEY, JSON.stringify(all));
  } catch { /* ignore */ }
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function Home({ authed, onAuthRequired, embedded = false }) {
  const [profile, setProfile] = useState(null);
  const [profileReady, setProfileReady] = useState(false);
  const [activeTab, setActiveTab] = useState('world');
  const [stories, setStories] = useState([]);
  const [storiesLoading, setStoriesLoading] = useState(true);
  const [storiesError, setStoriesError] = useState('');
  const [learnedToday, setLearnedToday] = useState([]);
  const [toastMsg, setToastMsg] = useState(null);
  const [followMap, setFollowMap] = useState({});
  const [showNudge, setShowNudge] = useState(false);

  const [tourStep, setTourStep] = useState(null); // always null until user accepts
  const [showTourPrompt, setShowTourPrompt] = useState(false);
  const [showTourHint, setShowTourHint] = useState(false);
  const [showBriefed, setShowBriefed] = useState(false);
  const [showPanel, setShowPanel] = useState(true);

  const storyCache = useRef({});
  const openedStoryKeys = useRef(new Set());
  const briefedShown = useRef(false);
  const tabSwitchCount = useRef(0);
  const nudgeDismissed = useRef(sessionStorage.getItem('brief_nudge_dismissed') === '1');

  // Show tour prompt after 4 seconds if tour hasn't been completed
  useEffect(() => {
    if (embedded) return; // no tour in widget mode
    if (localStorage.getItem('brief_tour_done')) return;
    const t = setTimeout(() => setShowTourPrompt(true), 4000);
    return () => clearTimeout(t);
  }, [embedded]);

  // ── Initialise based on auth state ──────────────────────────────────────────
  useEffect(() => {
    if (!authed) {
      setLearnedToday(getLocalLearnedToday());
      setProfile(null);
      setFollowMap({});
      setProfileReady(true);
      return;
    }

    api.getProfile()
      .then(p => setProfile(p))
      .catch(() => {})
      .finally(() => setProfileReady(true));

    api.getLearnedToday()
      .then(data => setLearnedToday(Array.isArray(data) ? data : data.concepts || []))
      .catch(() => {});

    api.getFollowing()
      .then(data => {
        const map = {};
        (data.followed || []).forEach(f => { map[f.story_key] = f.id; });
        setFollowMap(map);
      })
      .catch(() => {});
  }, [authed]);

  useEffect(() => {
    storyCache.current = {};
  }, [profile?.city]);

  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  useEffect(() => {
    if (!profileReady) return;
    loadStories(activeTab);
  }, [activeTab, profileReady, profile?.city]);

  // Background prefetch
  useEffect(() => {
    if (!profileReady) return;
    const fixedTabs = ['world', 'national', 'state', 'local'];
    const interestTabs = (profile?.interests || []).map(i => i.topic);
    const toPreload = [...fixedTabs, ...interestTabs].filter(t => t !== activeTab);

    let cancelled = false;
    (async () => {
      for (const tab of toPreload) {
        if (cancelled) break;
        const key = cacheKey(tab);
        if (storyCache.current[key]) continue;
        try {
          const location = locationString();
          const data = await api.getStories(tab, location);
          if (!cancelled) storyCache.current[key] = data.stories || [];
        } catch (_) {}
        await new Promise(r => setTimeout(r, 800));
      }
    })();
    return () => { cancelled = true; };
  }, [profileReady, profile?.city]);

  function locationString() {
    if (!profile) return '';
    return [profile.city, profile.state, profile.country].filter(Boolean).join(', ');
  }

  function cacheKey(tab) {
    return `${tab}::${profile?.city || 'global'}`;
  }

  async function loadStories(tab) {
    const key = cacheKey(tab);
    if (storyCache.current[key]) {
      setStories(storyCache.current[key]);
      setStoriesLoading(false);
      return;
    }
    setStoriesLoading(true);
    setStoriesError('');
    try {
      const data = await api.getStories(tab, locationString());
      // Only apply results if this tab is still the active one
      if (activeTabRef.current !== tab) return;
      const fetched = data.stories || [];
      storyCache.current[key] = fetched;
      setStories(fetched);
    } catch (_) {
      if (activeTabRef.current !== tab) return;
      setStoriesError("couldn't load stories — try again");
      setStories([]);
    } finally {
      if (activeTabRef.current === tab) setStoriesLoading(false);
    }
  }

  function handleTabChange(tab) {
    setActiveTab(tab);
    trackEvent('tab_switch', { tab });

    if (!authed && !nudgeDismissed.current) {
      tabSwitchCount.current += 1;
      if (tabSwitchCount.current >= 3) setShowNudge(true);
    }
  }

  function handleTourAccept() {
    setShowTourPrompt(false);
    setShowTourHint(false);
    setTourStep(0);
  }

  function handleTourDecline() {
    setShowTourPrompt(false);
    setShowTourHint(true);
  }

  function handleTourHintClick() {
    setShowTourHint(false);
    setTourStep(0);
  }

  function handleTourEngaged() {
    // User has engaged with the app (chip click or AI chat) — dismiss hint
    setShowTourHint(false);
  }

  function handleTourAdvance(action) {
    if (action === 'skip' || tourStep >= 5) {
      setTourStep(null);
      setShowTourHint(false);
      localStorage.setItem('brief_tour_done', '1');
    } else {
      setTourStep(prev => prev + 1);
    }
  }

  function handleStoryOpen(storyKey) {
    openedStoryKeys.current.add(storyKey);
    if (briefedShown.current) return;

    // All 4 fixed tabs must have been loaded and cached
    const FIXED_TABS = ['world', 'national', 'state', 'local'];
    const allFixed = FIXED_TABS.every(tab => storyCache.current[cacheKey(tab)] !== undefined);
    if (!allFixed) return;

    // Every story in every cached tab must have been opened
    const allOpened = Object.values(storyCache.current).every(stories =>
      stories.every(s => openedStoryKeys.current.has(s.key))
    );
    if (!allOpened) return;

    briefedShown.current = true;
    setShowBriefed(true);
  }

  function handleNudgeDismiss() {
    setShowNudge(false);
    nudgeDismissed.current = true;
    sessionStorage.setItem('brief_nudge_dismissed', '1');
  }

  async function handleLocationChange(city, state, country) {
    setProfile(prev => prev ? { ...prev, city, state, country } : { city, state, country });
    try { await api.updateLocation(city, state, country); } catch (_) {}
  }

  function handleInterestsChange(newInterests) {
    setProfile(prev => prev ? { ...prev, interests: newInterests } : { interests: newInterests });
  }

  function handleFollow(storyKey, followDocId) {
    setFollowMap(prev => ({ ...prev, [storyKey]: followDocId }));
  }

  function handleUnfollow(storyKey) {
    setFollowMap(prev => { const next = { ...prev }; delete next[storyKey]; return next; });
  }

  const handleConceptLearned = useCallback(async (key, label, short, long) => {
    handleTourEngaged();
    if (!authed) {
      saveLocalConcept(key, label, short, long);
      const updated = getLocalLearnedToday();
      setLearnedToday(updated);
      if (updated.length > 0 && updated.length % 3 === 0) {
        setToastMsg(`You've explored ${updated.length} ideas today`);
      }
      return;
    }
    try {
      await api.learnConcept(key, label, short, long);
      const data = await api.getLearnedToday();
      const concepts = Array.isArray(data) ? data : data.concepts || [];
      setLearnedToday(concepts);
      if (concepts.length > 0 && concepts.length % 3 === 0) {
        setToastMsg(`You've explored ${concepts.length} ideas today`);
      }
    } catch (_) {}
  }, [authed]);

  return (
    <div className={`home ${embedded ? 'home--embedded' : ''}`}>
      <div className="container">
        <Masthead
          profile={profile}
          authed={authed}
          onLocationChange={handleLocationChange}
          onAuthRequired={onAuthRequired}
          showTourHint={showTourHint}
          onTourHintClick={handleTourHintClick}
        />
        <TabBar
          activeTab={activeTab}
          interests={profile?.interests || []}
          authed={authed}
          onTabChange={handleTabChange}
          onInterestsChange={handleInterestsChange}
          onAuthRequired={onAuthRequired}
          userCountry={profile?.country || ''}
        />

        {showNudge && !authed && (
          <div className="login-nudge-banner">
            <span>Enjoying The Brief?</span>
            <button
              className="login-nudge-cta"
              onClick={() => { handleNudgeDismiss(); onAuthRequired('nudge'); }}
            >
              Log in to make it yours →
            </button>
            <button className="login-nudge-dismiss" onClick={handleNudgeDismiss}>×</button>
          </div>
        )}

        <div className="stories-section">
          {storiesLoading ? (
            <div className="loading-stories">fetching stories…</div>
          ) : storiesError ? (
            <div className="loading-stories">{storiesError}</div>
          ) : (
            <StoryList
              stories={stories}
              learnedToday={learnedToday}
              onConceptLearned={handleConceptLearned}
              followMap={followMap}
              onFollow={handleFollow}
              onUnfollow={handleUnfollow}
              authed={authed}
              onAuthRequired={onAuthRequired}
              tourStep={tourStep}
              onTourAdvance={handleTourAdvance}
              onStoryOpen={handleStoryOpen}
              onQuestionAsked={handleTourEngaged}
            />
          )}
        </div>
      </div>

      {authed && !embedded && (
        <FollowingPanel
          show={showPanel}
          onClose={() => setShowPanel(false)}
          onOpen={() => setShowPanel(true)}
        />
      )}

      {toastMsg && <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />}

      {showBriefed && !embedded && <BriefedModal onClose={() => setShowBriefed(false)} />}

      {showTourPrompt && !embedded && (
        <TourPrompt onAccept={handleTourAccept} onDecline={handleTourDecline} />
      )}

      {!embedded && tourStep !== null && tourStep <= 2 && (() => {
        const stepDef = TOUR_STEPS[tourStep];
        return (
          <TourTooltip
            key={tourStep}
            targetId={stepDef.targetId}
            title={stepDef.title}
            body={stepDef.body}
            step={tourStep + 1}
            total={6}
            onNext={handleTourAdvance}
            onSkip={() => handleTourAdvance('skip')}
            isLast={false}
          />
        );
      })()}
    </div>
  );
}
