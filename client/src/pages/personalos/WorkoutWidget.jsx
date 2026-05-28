import { useState, useEffect, useMemo } from 'react';
import { api } from '../../api.js';

const EXERCISE_OPTIONS = [
  'skipping',
  'squats',
  'weighted squats',
  'arm lifts',
  'arm curls',
  'cross crunches',
];

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildLogMap(entries) {
  const map = {};
  for (const e of entries) {
    if (!map[e.date]) map[e.date] = [];
    for (const ex of (e.exercises || [])) {
      map[e.date].push({ name: ex.name, reps: ex.reps });
    }
  }
  return map;
}

function calcStreak(logMap) {
  let streak = 0;
  const d = new Date();
  const key = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

  if (logMap[key(d)] && logMap[key(d)].length > 0) {
    streak++;
    d.setDate(d.getDate() - 1);
  } else {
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
    const totalReps = entries.reduce((s, e) => s + (e.reps || 0), 0);
    let level = 0;
    if (totalReps > 0) level = 1;
    if (totalReps >= 50) level = 2;
    if (totalReps >= 150) level = 3;
    if (totalReps >= 300) level = 4;

    const detail = entries.map(e => `${e.name}: ${e.reps}`).join(', ');
    const label = entries.length > 0
      ? `${key}: ${totalReps} reps (${detail})`
      : `${key}: no workout`;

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
          <span className="reading-heatmap-title">Workout log — last {days} days</span>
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

export default function WorkoutWidget() {
  const [entries, setEntries] = useState([]);
  const [rows, setRows] = useState([{ name: EXERCISE_OPTIONS[0], reps: '' }]);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getWorkoutLog(120)
      .then(setEntries)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const logMap = useMemo(() => buildLogMap(entries), [entries]);
  const streak = useMemo(() => calcStreak(logMap), [logMap]);
  const todayEntries = logMap[todayKey()] || [];

  function updateRow(i, field, value) {
    setRows(prev => prev.map((r, idx) => idx === i ? { ...r, [field]: value } : r));
  }

  function addRow() {
    setRows(prev => [...prev, { name: EXERCISE_OPTIONS[0], reps: '' }]);
  }

  function removeRow(i) {
    setRows(prev => prev.length === 1 ? prev : prev.filter((_, idx) => idx !== i));
  }

  function handleLog(e) {
    e.preventDefault();
    const clean = rows
      .map(r => ({ name: r.name, reps: parseInt(r.reps, 10) }))
      .filter(r => r.name && r.reps > 0);
    if (clean.length === 0) return;

    const tempEntry = { id: `temp-${Date.now()}`, exercises: clean, date: todayKey() };
    setEntries(prev => [tempEntry, ...prev]);
    setRows([{ name: EXERCISE_OPTIONS[0], reps: '' }]);

    api.logWorkout(clean)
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
      <form className="workout-form" onSubmit={handleLog}>
        <span className="reading-label">Workout today:</span>
        {rows.map((row, i) => (
          <div key={i} className="reading-input-row workout-row">
            <select
              className="reading-input reading-input--book workout-select"
              value={row.name}
              onChange={e => updateRow(i, 'name', e.target.value)}
            >
              {EXERCISE_OPTIONS.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
            <input
              className="reading-input reading-input--pages"
              type="number"
              placeholder="Reps"
              min="1"
              value={row.reps}
              onChange={e => updateRow(i, 'reps', e.target.value)}
            />
            {rows.length > 1 && (
              <button
                type="button"
                className="workout-remove-btn"
                onClick={() => removeRow(i)}
                title="Remove"
              >×</button>
            )}
          </div>
        ))}
        <div className="workout-actions">
          <button type="button" className="workout-add-btn" onClick={addRow}>+ exercise</button>
          <button className="reading-log-btn" type="submit">Log</button>
        </div>
      </form>

      <div className="reading-meta">
        <span className="reading-streak">
          {streak > 0 ? `${streak}-day streak` : 'No streak yet'}
        </span>
        <button className="reading-view-log" onClick={() => setShowHeatmap(true)}>
          View workout log
        </button>
      </div>

      {todayEntries.length > 0 && (
        <div className="reading-today-entries">
          {todayEntries.map((entry, i) => (
            <span key={i} className="reading-today-entry">
              {entry.name} — {entry.reps}
            </span>
          ))}
        </div>
      )}

      {showHeatmap && <Heatmap logMap={logMap} onClose={() => setShowHeatmap(false)} />}
    </div>
  );
}
