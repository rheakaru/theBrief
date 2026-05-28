import { useState } from 'react';
import { api } from '../api.js';
import LocationPicker from '../components/LocationPicker.jsx';

export default function Onboarding({ onDone }) {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!selected) return;
    setError('');
    setLoading(true);
    try {
      await api.updateLocation(selected.city, selected.state, 'India');
      onDone();
    } catch (err) {
      setError(err.message || 'something went wrong — try again');
      setLoading(false);
    }
  }

  return (
    <div className="onboarding-page">
      <h1 className="onboarding-title">where are you based?</h1>
      <form className="onboarding-form" onSubmit={handleSubmit}>
        <LocationPicker
          onSelect={(city, state) => setSelected({ city, state })}
          autoDetect={true}
        />
        {error && <span className="onboarding-error">{error}</span>}
        <button
          className="onboarding-submit-btn"
          type="submit"
          disabled={loading || !selected}
        >
          {loading ? 'saving…' : 'continue →'}
        </button>
      </form>
    </div>
  );
}
