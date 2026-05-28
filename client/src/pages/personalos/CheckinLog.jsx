import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api.js';

const DAYS_TO_SHOW = 365; // last year

function ymd(date) {
  // YYYY-MM-DD in local time
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatDateLong(date) {
  return date.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
}

function intensityClass(count) {
  if (!count) return 'heatmap-cell--0';
  if (count >= 6) return 'heatmap-cell--4';
  if (count >= 4) return 'heatmap-cell--3';
  if (count >= 2) return 'heatmap-cell--2';
  return 'heatmap-cell--1';
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CheckinLog() {
  const [entries, setEntries] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hovered, setHovered] = useState(null);

  useEffect(() => {
    api.getCheckins()
      .then(data => setEntries(data.entries || []))
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, []);

  // Group entries by YYYY-MM-DD with counts
  const countsByDay = useMemo(() => {
    const map = new Map();
    (entries || []).forEach(e => {
      const key = ymd(new Date(e.created_at));
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [entries]);

  // Build the grid: weeks across, days down. Start at the Sunday that
  // contains "DAYS_TO_SHOW days ago" so each column is a full Sun-Sat week.
  const weeks = useMemo(() => {
    const today = startOfDay(new Date());
    const start = new Date(today);
    start.setDate(start.getDate() - (DAYS_TO_SHOW - 1));
    // Walk back to the Sunday on or before `start`
    while (start.getDay() !== 0) start.setDate(start.getDate() - 1);

    const cols = [];
    let cursor = new Date(start);
    while (cursor <= today) {
      const week = [];
      for (let i = 0; i < 7; i++) {
        if (cursor > today) {
          week.push(null);
        } else {
          week.push(new Date(cursor));
        }
        cursor.setDate(cursor.getDate() + 1);
      }
      cols.push(week);
    }
    return cols;
  }, []);

  // Month labels above the grid (positioned over the first week of each month)
  const monthMarkers = useMemo(() => {
    const markers = [];
    let lastMonth = -1;
    weeks.forEach((week, weekIdx) => {
      const firstReal = week.find(Boolean);
      if (!firstReal) return;
      const m = firstReal.getMonth();
      if (m !== lastMonth) {
        markers.push({ weekIdx, label: MONTH_LABELS[m] });
        lastMonth = m;
      }
    });
    return markers;
  }, [weeks]);

  const todayKey = ymd(new Date());
  const todaysEntries = (entries || []).filter(e => ymd(new Date(e.created_at)) === todayKey);
  const totalCheckins = entries?.length || 0;
  const totalDays = countsByDay.size;
  const currentStreak = computeStreak(countsByDay);

  return (
    <div className="checkin-log-page">
      <header className="checkin-log-header">
        <div>
          <h1 className="checkin-log-title">Check-ins</h1>
          <p className="checkin-log-subtitle">
            A year of moods, thoughts, and reflections. Each square is a day —
            darker means more entries.
          </p>
        </div>
        <a className="checkin-log-back" href="/personalos">← back to personalOS</a>
      </header>

      {loading ? (
        <p className="checkin-log-loading">Loading…</p>
      ) : (
        <>
          <div className="checkin-stats">
            <div className="checkin-stat">
              <span className="checkin-stat-value">{totalCheckins}</span>
              <span className="checkin-stat-label">total check-ins</span>
            </div>
            <div className="checkin-stat">
              <span className="checkin-stat-value">{totalDays}</span>
              <span className="checkin-stat-label">days logged</span>
            </div>
            <div className="checkin-stat">
              <span className="checkin-stat-value">{currentStreak}</span>
              <span className="checkin-stat-label">day streak</span>
            </div>
          </div>

          <section className="checkin-heatmap-section">
            <div className="heatmap-month-row">
              <div className="heatmap-day-spacer" />
              {monthMarkers.map((m, i) => {
                const next = monthMarkers[i + 1]?.weekIdx ?? weeks.length;
                const span = next - m.weekIdx;
                return (
                  <span
                    key={m.weekIdx}
                    className="heatmap-month-label"
                    style={{ gridColumn: `span ${span}` }}
                  >
                    {m.label}
                  </span>
                );
              })}
            </div>

            <div className="heatmap-grid-wrap">
              <div className="heatmap-day-labels">
                {DAY_LABELS.map((d, i) => (
                  <span
                    key={d}
                    className="heatmap-day-label"
                    style={{ visibility: i % 2 === 1 ? 'visible' : 'hidden' }}
                  >
                    {d}
                  </span>
                ))}
              </div>
              <div
                className="checkin-heatmap-grid"
                style={{ gridTemplateColumns: `repeat(${weeks.length}, 12px)` }}
              >
                {weeks.map((week, wi) => (
                  <div key={wi} className="checkin-heatmap-col">
                    {week.map((day, di) => {
                      if (!day) return <div key={di} className="heatmap-cell heatmap-cell--empty" />;
                      const key = ymd(day);
                      const count = countsByDay.get(key) || 0;
                      return (
                        <div
                          key={di}
                          className={`heatmap-cell ${intensityClass(count)}`}
                          onMouseEnter={() => setHovered({ date: day, count })}
                          onMouseLeave={() => setHovered(null)}
                          title={`${formatDateLong(day)} — ${count} ${count === 1 ? 'entry' : 'entries'}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="heatmap-legend">
              <span className="heatmap-legend-label">less</span>
              <div className="heatmap-cell heatmap-cell--0" />
              <div className="heatmap-cell heatmap-cell--1" />
              <div className="heatmap-cell heatmap-cell--2" />
              <div className="heatmap-cell heatmap-cell--3" />
              <div className="heatmap-cell heatmap-cell--4" />
              <span className="heatmap-legend-label">more</span>
              {hovered && (
                <span className="heatmap-hover-label">
                  {formatDateLong(hovered.date)} · {hovered.count} {hovered.count === 1 ? 'entry' : 'entries'}
                </span>
              )}
            </div>
          </section>

          {todaysEntries.length > 0 && (
            <section className="checkin-today">
              <h3 className="checkin-section-title">Today</h3>
              <ul className="checkin-list">
                {todaysEntries.map(entry => (
                  <li key={entry.id} className="checkin-entry">
                    <span className="checkin-entry-time">
                      {new Date(entry.created_at).toLocaleTimeString('en-US', {
                        hour: 'numeric', minute: '2-digit',
                      })}
                    </span>
                    <p className="checkin-entry-text">{entry.text}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="checkin-recent">
            <h3 className="checkin-section-title">Recent</h3>
            {(entries || []).filter(e => ymd(new Date(e.created_at)) !== todayKey).slice(0, 30).length === 0 ? (
              <p className="checkin-empty">No earlier entries yet.</p>
            ) : (
              <ul className="checkin-list">
                {(entries || [])
                  .filter(e => ymd(new Date(e.created_at)) !== todayKey)
                  .slice(0, 30)
                  .map(entry => (
                    <li key={entry.id} className="checkin-entry">
                      <span className="checkin-entry-date">
                        {new Date(entry.created_at).toLocaleDateString('en-US', {
                          month: 'short', day: 'numeric',
                        })}
                      </span>
                      <p className="checkin-entry-text">{entry.text}</p>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

// Compute current streak (consecutive days with at least 1 check-in, ending today or yesterday)
function computeStreak(countsByDay) {
  let streak = 0;
  const cursor = startOfDay(new Date());
  // If no entry today, start from yesterday so a streak isn't broken just because
  // the user hasn't logged yet today.
  if (!countsByDay.has(ymd(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (countsByDay.has(ymd(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
