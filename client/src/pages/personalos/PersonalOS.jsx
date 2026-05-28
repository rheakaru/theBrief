import { useState, useEffect } from 'react';
import { api } from '../../api.js';
import BriefWidget from './BriefWidget.jsx';
import InboxWidget from './InboxWidget.jsx';
import ScheduleWidget from './ScheduleWidget.jsx';
import ChapelWidget from './ChapelWidget.jsx';
import HoovuWidget from './HoovuWidget.jsx';
import CahootsWidget from './CahootsWidget.jsx';
import VendettaHomeWidget from './VendettaHomeWidget.jsx';
import VendettaChatsWidget from './VendettaChatsWidget.jsx';
import TodoWidget from './TodoWidget.jsx';
import ReadingWidget from './ReadingWidget.jsx';
import WorkoutWidget from './WorkoutWidget.jsx';
import CheckinWidget from './CheckinWidget.jsx';
import WritingIdeasWidget from './WritingIdeasWidget.jsx';
import CheckinLog from './CheckinLog.jsx';
import WritingIdeasLog from './WritingIdeasLog.jsx';

function formatDate(d) {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export default function PersonalOS({ authed, onAuthRequired }) {
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    if (!authed) return;
    api.getProfile().then(setProfile).catch(() => {});
  }, [authed]);

  const today = new Date();
  const greeting = (() => {
    const h = today.getHours();
    if (h < 5) return 'Good evening';
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  })();

  const name = profile?.email ? profile.email.split('@')[0] : '';

  // Demo / preview mode: blur everything inside tile bodies so the user can
  // share a screenshot of their personalOS layout without revealing details.
  const isDemo =
    typeof window !== 'undefined' &&
    (window.location.pathname.endsWith('/demo') ||
      new URLSearchParams(window.location.search).has('demo'));

  // Subroutes (full-page log views). Live under /personalos/* so the auth
  // wall is shared with the dashboard. Don't render the dashboard if we're
  // showing one of these.
  if (typeof window !== 'undefined') {
    const path = window.location.pathname;
    if (path.startsWith('/personalos/checkins')) return <CheckinLog />;
    if (path.startsWith('/personalos/writing-ideas')) return <WritingIdeasLog />;
  }

  return (
    <div className={`personalos ${isDemo ? 'personalos--demo' : ''}`}>
      <header className="personalos-masthead">
        <div className="personalos-masthead-greeting">
          <h1 className="personalos-title">
            {greeting}{name ? `, ${name}` : ''}
          </h1>
          <p className="personalos-subtitle">{formatDate(today)}</p>
        </div>
        <div className="personalos-masthead-right">
          {isDemo && (
            <div className="personalos-demo-pill">
              <span className="personalos-demo-pill-dot" />
              <span>preview · content blurred</span>
              <a href="/personalos" className="personalos-demo-exit">exit ↗</a>
            </div>
          )}
          {!isDemo && <CheckinWidget />}
        </div>
      </header>

      {/* ─── Row 1: (Schedule + Brief) · Todos · (Reading + Workout) ─── */}
      <div className="personalos-row personalos-row--3-auto">
        <div className="personalos-stack">
          <div className="personalos-tile personalos-tile--schedule">
            <div className="personalos-tile-header">
              <span className="personalos-tile-label">Today's schedule</span>
            </div>
            <div className="personalos-tile-body personalos-tile-body--scroll">
              <ScheduleWidget />
            </div>
          </div>

          <div className="personalos-tile personalos-tile--brief">
            <div className="personalos-tile-header">
              <span className="personalos-tile-label">Today's brief</span>
              <a className="personalos-tile-open" href="/">open full →</a>
            </div>
            <div className="personalos-tile-body personalos-tile-body--scroll">
              <BriefWidget authed={authed} onAuthRequired={onAuthRequired} />
            </div>
          </div>
        </div>

        <div className="personalos-tile personalos-tile--todos">
          <div className="personalos-tile-header">
            <span className="personalos-tile-label">To-dos</span>
          </div>
          <div className="personalos-tile-body personalos-tile-body--scroll">
            <TodoWidget />
          </div>
        </div>

        <div className="personalos-stack">
          <div className="personalos-tile personalos-tile--reading personalos-tile--auto">
            <div className="personalos-tile-header">
              <span className="personalos-tile-label">Reading</span>
            </div>
            <div className="personalos-tile-body">
              <ReadingWidget />
            </div>
          </div>

          <div className="personalos-tile personalos-tile--reading personalos-tile--auto">
            <div className="personalos-tile-header">
              <span className="personalos-tile-label">Workout</span>
            </div>
            <div className="personalos-tile-body">
              <WorkoutWidget />
            </div>
          </div>

          <div className="personalos-tile personalos-tile--writing-ideas personalos-tile--auto">
            <div className="personalos-tile-header">
              <span className="personalos-tile-label">Writing ideas</span>
            </div>
            <div className="personalos-tile-body">
              <WritingIdeasWidget />
            </div>
          </div>
        </div>
      </div>

      {/* ─── Row 2: Hoovu dashboard · Inbox ─── */}
      <div className="personalos-row personalos-row--2">
        <div className="personalos-tile personalos-tile--hoovu">
          <div className="personalos-tile-header">
            <span className="personalos-tile-label">Hoovu dashboard</span>
            <a
              className="personalos-tile-open"
              href="https://secondtry-1ec7d.web.app/adminPages/founderPage.html"
              target="_blank"
              rel="noopener noreferrer"
            >
              open full →
            </a>
          </div>
          <div className="personalos-tile-body">
            <HoovuWidget />
          </div>
        </div>

        <div className="personalos-tile personalos-tile--inbox">
          <div className="personalos-tile-header">
            <span className="personalos-tile-label">Inbox</span>
            <a className="personalos-tile-open" href="/inbox">open full →</a>
          </div>
          <div className="personalos-tile-body personalos-tile-body--scroll">
            <InboxWidget />
          </div>
        </div>
      </div>

      {/* ─── Row 3: Chapel · Cahoots · Vendetta · Vendetta chats ─── */}
      <div className="personalos-row personalos-row--4">
        <div className="personalos-tile personalos-tile--chapel">
          <div className="personalos-tile-header">
            <span className="personalos-tile-label">Chapel</span>
          </div>
          <div className="personalos-tile-body">
            <ChapelWidget />
          </div>
        </div>

        <div className="personalos-tile personalos-tile--cahoots">
          <div className="personalos-tile-header">
            <span className="personalos-tile-label">Cahoots</span>
          </div>
          <div className="personalos-tile-body">
            <CahootsWidget />
          </div>
        </div>

        <div className="personalos-tile personalos-tile--vendetta-home">
          <div className="personalos-tile-header">
            <span className="personalos-tile-label">Vendetta · home</span>
          </div>
          <div className="personalos-tile-body">
            <VendettaHomeWidget />
          </div>
        </div>

        <div className="personalos-tile personalos-tile--vendetta-chats">
          <div className="personalos-tile-header">
            <span className="personalos-tile-label">Vendetta · chats</span>
          </div>
          <div className="personalos-tile-body">
            <VendettaChatsWidget />
          </div>
        </div>
      </div>
    </div>
  );
}
