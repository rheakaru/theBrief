import { useState } from 'react';
import LocationPicker from './LocationPicker.jsx';

function formatDate(d) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function locationLabel(profile) {
  if (!profile) return 'set location';
  const parts = [profile.city, profile.state].filter(Boolean);
  if (parts.length === 0) return 'set location';
  return parts.join(', ');
}

export default function Masthead({ profile, authed, onLocationChange, onAuthRequired, showTourHint, onTourHintClick }) {
  const [editing, setEditing] = useState(false);
  const today = new Date();

  function handleLocationClick() {
    if (!authed) { onAuthRequired('location'); return; }
    setEditing(true);
  }

  function handleSelect(city, state, country) {
    setEditing(false);
    onLocationChange(city, state, country || profile?.country || '');
  }

  return (
    <div className="masthead">
      <h1 className="masthead-title">the brief</h1>
      <div className="masthead-meta">
        <span className="masthead-date">{formatDate(today)}</span>
        <div className="masthead-location-wrap">
          {editing ? (
            <LocationPicker onSelect={handleSelect} compact={true} />
          ) : (
            <button id="tour-location" className="masthead-location-btn" onClick={handleLocationClick}>
              {locationLabel(profile)}
            </button>
          )}
          {showTourHint && !editing && (
            <button className="masthead-tour-hint" onClick={onTourHintClick} title="Take the tour">
              take the tour
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
