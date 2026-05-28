import { useState, useEffect } from 'react';
import { gmailApi } from '../inbox/inboxApi.js';

function formatTime(iso) {
  const d = new Date(iso);
  const h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 || 12;
  const mm = String(m).padStart(2, '0');
  return `${hh}:${mm} ${ampm}`;
}

function durationLabel(start, end) {
  const ms = new Date(end) - new Date(start);
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export default function ScheduleWidget() {
  const [events, setEvents] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await gmailApi.getCalendarToday();
        if (cancelled) return;
        setEvents(data.events || []);
      } catch (err) {
        if (cancelled) return;
        if (/reconnect/i.test(err.message) || err.message.includes('403')) {
          setNeedsReconnect(true);
        } else {
          setError(err.message || 'Failed to load schedule');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  async function handleReconnect() {
    try {
      const { url } = await gmailApi.getAuthUrl();
      window.location.href = url;
    } catch (err) {
      console.error('Reconnect failed:', err);
    }
  }

  if (loading) {
    return <p className="schedule-loading">Loading today's schedule…</p>;
  }

  if (needsReconnect) {
    return (
      <div className="schedule-empty">
        <p>Calendar access not granted yet.</p>
        <button className="schedule-reconnect" onClick={handleReconnect}>
          Reconnect Gmail to allow calendar
        </button>
      </div>
    );
  }

  if (error) {
    return <p className="schedule-error">{error}</p>;
  }

  const allDay = (events || []).filter(e => e.allDay);
  const timed = (events || [])
    .filter(e => !e.allDay && e.start && e.end)
    .sort((a, b) => new Date(a.start) - new Date(b.start));

  const nowMs = now.getTime();
  const nextEventIdx = timed.findIndex(e => new Date(e.start).getTime() > nowMs);

  if (allDay.length === 0 && timed.length === 0) {
    return (
      <div className="schedule-list schedule-list--empty">
        <p className="schedule-empty-inline">Nothing scheduled today.</p>
      </div>
    );
  }

  return (
    <div className="schedule-list">
      {allDay.length > 0 && (
        <div className="schedule-section">
          <div className="schedule-section-label">All day</div>
          {allDay.map(e => (
            <div key={e.id} className="schedule-row schedule-row--all-day">
              <div className="schedule-row-time">
                <span className="schedule-row-time-all-day">All day</span>
              </div>
              <div className="schedule-row-body">
                <span className="schedule-row-title">{e.summary}</span>
                {e.location && <span className="schedule-row-location">{e.location}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {timed.length > 0 && (
        <div className="schedule-section">
          {timed.map((e, i) => {
            const startMs = new Date(e.start).getTime();
            const endMs = new Date(e.end).getTime();
            const isNow = startMs <= nowMs && nowMs <= endMs;
            const isPast = endMs < nowMs;
            const isNext = i === nextEventIdx;

            return (
              <a
                key={e.id}
                href={e.htmlLink || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className={`schedule-row ${isNow ? 'schedule-row--now' : ''} ${isPast ? 'schedule-row--past' : ''} ${isNext ? 'schedule-row--next' : ''}`}
              >
                <div className="schedule-row-time">
                  <span className="schedule-row-time-start">{formatTime(e.start)}</span>
                  <span className="schedule-row-time-dur">{durationLabel(e.start, e.end)}</span>
                </div>
                <div className="schedule-row-body">
                  <span className="schedule-row-title">{e.summary}</span>
                  {e.location && <span className="schedule-row-location">{e.location}</span>}
                  {isNow && <span className="schedule-row-now-badge">Now</span>}
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
