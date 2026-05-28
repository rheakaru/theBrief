import { useState, useEffect, useRef } from 'react';

async function reverseGeocode(lat, lon) {
  const r = await fetch(
    `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
    { headers: { 'Accept-Language': 'en' } }
  );
  const data = await r.json();
  return {
    city: data.address?.city || data.address?.town || data.address?.village || '',
    state: data.address?.state || '',
    country: data.address?.country || '',
  };
}

async function searchCities(query) {
  const r = await fetch(
    `https://nominatim.openstreetmap.org/search?city=${encodeURIComponent(query)}&format=json&addressdetails=1&limit=10&dedupe=1`,
    { headers: { 'Accept-Language': 'en' } }
  );
  const data = await r.json();
  const seen = new Set();
  const results = [];
  for (const item of data) {
    const city =
      item.address?.city ||
      item.address?.town ||
      item.address?.municipality ||
      item.address?.village ||
      item.name ||
      '';
    const state = item.address?.state || item.address?.county || item.address?.region || '';
    const country = item.address?.country || '';
    if (!city) continue;
    const key = `${city.toLowerCase()}::${country.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({ city, state, country });
  }
  return results.slice(0, 7);
}

// props:
//   onSelect(city, state, country)  — called when user picks or auto-detect resolves
//   autoDetect                      — fire geolocation on mount
//   compact                         — smaller styling (masthead usage)
export default function LocationPicker({ onSelect, autoDetect = false, compact = false }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const containerRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (autoDetect) tryDetect();
  }, []);

  useEffect(() => {
    function handleClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    if (query.length < 2) { setResults([]); setOpen(false); return; }
    clearTimeout(debounceRef.current);
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const found = await searchCities(query);
        setResults(found);
        setOpen(true);
      } catch (_) {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(debounceRef.current);
  }, [query]);

  async function tryDetect() {
    if (!navigator.geolocation) return;
    setDetecting(true);
    try {
      const pos = await new Promise((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, { timeout: 8000 })
      );
      const { city, state, country } = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
      if (city) {
        setQuery(city);
        onSelect(city, state, country);
      }
    } catch (_) {
      // user denied or timed out — let them pick manually
    } finally {
      setDetecting(false);
    }
  }

  function selectCity(city, state, country) {
    setQuery(city);
    setOpen(false);
    onSelect(city, state, country);
  }

  const exactMatch = results.some(r => r.city.toLowerCase() === query.toLowerCase());
  const showCustom = query.length > 1 && !exactMatch && !searching;

  return (
    <div className={`location-picker${compact ? ' location-picker-compact' : ''}`} ref={containerRef}>
      <div className="location-input-row">
        <input
          className="location-input"
          value={query}
          onChange={e => { setQuery(e.target.value); }}
          onFocus={() => { if (results.length > 0) setOpen(true); }}
          placeholder={detecting ? 'detecting…' : searching ? 'searching…' : 'search any city…'}
          disabled={detecting}
          autoFocus={!compact}
        />
        <button
          className="location-detect-btn"
          type="button"
          onClick={tryDetect}
          disabled={detecting}
          title="auto-detect my location"
        >
          {detecting ? '…' : '◎'}
        </button>
      </div>
      {open && (results.length > 0 || showCustom) && (
        <ul className="location-dropdown">
          {results.map(({ city, state, country }) => (
            <li
              key={`${city}-${state}-${country}`}
              className="location-option"
              onMouseDown={() => selectCity(city, state, country)}
            >
              <span className="location-option-city">{city}</span>
              <span className="location-option-state">{country}</span>
            </li>
          ))}
          {showCustom && (
            <li
              className="location-option location-option-custom"
              onMouseDown={() => selectCity(query, '', '')}
            >
              <span className="location-option-city">use "{query}"</span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
