import { useState, useEffect, useMemo } from 'react';
import { api } from '../../api.js';

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildLogMap(entries) {
  const map = {};
  for (const e of entries) {
    if (!map[e.date]) map[e.date] = [];
    map[e.date].push({ book: e.book, pages: e.pages });
  }
  return map;
}

function calcStreak(logMap) {
  let streak = 0;
  const d = new Date();
  const key = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

  // Check today first, then walk backwards
  if (logMap[key(d)] && logMap[key(d)].length > 0) {
    streak++;
    d.setDate(d.getDate() - 1);
  } else {
    // If today has no entry, check if yesterday starts a streak
    d.setDate(d.getDate() - 1);
    if (!logMap[key(d)] || logMap[key(d)].length === 0) return 0;
    streak++;
    d.setDate(d.getDate() - 1);
  }

  while (logMap[key(d)] && logMap[key(d)].length > 0) {
    streak++;
    d.setDate(d.getDate() - 1);
  }

  return streak;
}

function Heatmap({ logMap, onClose }) {
  const days = 120;
  const cells = [];
  const d = new Date();
  d.setDate(d.getDate() - days + 1);

  for (let i = 0; i < days; i++) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const entries = logMap[key] || [];
    const totalPages = entries.reduce((s, e) => s + (e.pages || 0), 0);
    let level = 0;
    if (totalPages > 0) level = 1;
    if (totalPages >= 20) level = 2;
    if (totalPages >= 50) level = 3;
    if (totalPages >= 100) level = 4;

    const books = entries.map(e => `${e.book}: ${e.pages}p`).join(', ');
    const label = entries.length > 0
      ? `${key}: ${totalPages} pages (${books})`
      : `${key}: no reading`;

    cells.push(
      <div
        key={key}
        className={`heatmap-cell heatmap-cell--${level}`}
        title={label}
      />
    );
    d.setDate(d.getDate() + 1);
  }

  const months = [];
  const md = new Date();
  md.setDate(md.getDate() - days + 1);
  let lastMonth = -1;
  for (let i = 0; i < days; i++) {
    const col = Math.floor(i / 7);
    if (md.getMonth() !== lastMonth) {
      lastMonth = md.getMonth();
      const name = md.toLocaleString('en', { month: 'short' });
      months.push(<span key={`${name}-${col}`} className="heatmap-month" style={{ gridColumn: col + 1 }}>{name}</span>);
    }
    md.setDate(md.getDate() + 1);
  }

  return (
    <div className="reading-heatmap-overlay" onClick={onClose}>
      <div className="reading-heatmap-card" onClick={e => e.stopPropagation()}>
        <div className="reading-heatmap-header">
          <span className="reading-heatmap-title">Reading log — last {days} days</span>
          <button className="reading-heatmap-close" onClick={onClose}>×</button>
        </div>
        <div className="heatmap-months">{months}</div>
        <div className="heatmap-grid">
          {cells}
        </div>
        <div className="heatmap-legend">
          <span className="heatmap-legend-label">Less</span>
          <div className="heatmap-cell heatmap-cell--0" />
          <div className="heatmap-cell heatmap-cell--1" />
          <div className="heatmap-cell heatmap-cell--2" />
          <div className="heatmap-cell heatmap-cell--3" />
          <div className="heatmap-cell heatmap-cell--4" />
          <span className="heatmap-legend-label">More</span>
        </div>
      </div>
    </div>
  );
}

export default function ReadingWidget() {
  const [entries, setEntries] = useState([]);
  const [book, setBook] = useState('');
  const [pages, setPages] = useState('');
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getReadingLog(120)
      .then(setEntries)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const logMap = useMemo(() => buildLogMap(entries), [entries]);
  const streak = useMemo(() => calcStreak(logMap), [logMap]);
  const todayEntries = logMap[todayKey()] || [];

  function handleLog(e) {
    e.preventDefault();
    const b = book.trim();
    const p = parseInt(pages, 10);
    if (!b || !p || p <= 0) return;

    // Optimistic add
    const tempEntry = { id: `temp-${Date.now()}`, book: b, pages: p, date: todayKey() };
    setEntries(prev => [tempEntry, ...prev]);
    setBook('');
    setPages('');

    api.logReading(b, p)
      .then(saved => {
        setEntries(prev => prev.map(e => e.id === tempEntry.id ? saved : e));
      })
      .catch(() => {
        setEntries(prev => prev.filter(e => e.id !== tempEntry.id));
      });
  }

  if (loading) {
    return <div className="reading-widget"><span className="reading-label" style={{ color: '#9b9589', fontStyle: 'italic' }}>Loading…</span></div>;
  }

  return (
    <div className="reading-widget">
      <form className="reading-input-row" onSubmit={handleLog}>
        <span className="reading-label">Reading today:</span>
        <input
          className="reading-input reading-input--book"
          type="text"
          placeholder="Book name"
          value={book}
          onChange={e => setBook(e.target.value)}
        />
        <input
          className="reading-input reading-input--pages"
          type="number"
          placeholder="Pages"
          min="1"
          value={pages}
          onChange={e => setPages(e.target.value)}
        />
        <button className="reading-log-btn" type="submit">Log</button>
      </form>

      <div className="reading-meta">
        <span className="reading-streak">
          {streak > 0 ? `${streak}-day streak` : 'No streak yet'}
        </span>
        <button className="reading-view-log" onClick={() => setShowHeatmap(true)}>
          View reading log
        </button>
      </div>

      {todayEntries.length > 0 && (
        <div className="reading-today-entries">
          {todayEntries.map((entry, i) => (
            <span key={i} className="reading-today-entry">
              {entry.book} — {entry.pages}p
            </span>
          ))}
        </div>
      )}

      {showHeatmap && <Heatmap logMap={logMap} onClose={() => setShowHeatmap(false)} />}
    </div>
  );
}
