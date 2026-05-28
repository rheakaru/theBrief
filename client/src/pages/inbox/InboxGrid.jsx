import BucketCard from './BucketCard.jsx';

function formatDate(d) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function locationLabel(profile) {
  if (!profile) return '';
  const parts = [profile.city, profile.state].filter(Boolean);
  return parts.join(', ');
}

function freshnessLabel(lastUpdated, refreshing) {
  if (refreshing) return 'refreshing…';
  if (!lastUpdated) return '';
  const diffMs = Date.now() - lastUpdated;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `updated ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `updated ${hrs}h ago`;
  return 'updated yesterday';
}

export default function InboxGrid({
  order,
  labels,
  buckets,
  profile,
  loading,
  refreshing,
  lastUpdated,
  onBucketClick,
}) {
  const today = new Date();
  const freshness = freshnessLabel(lastUpdated, refreshing);

  return (
    <div className="inbox-grid-wrapper">
      <div className="inbox-masthead">
        <h1 className="inbox-masthead-title">the brief inbox</h1>
        <div className="inbox-masthead-meta">
          <span className="inbox-masthead-date">{formatDate(today)}</span>
          <span className="inbox-masthead-right">
            {freshness && (
              <span className={`inbox-freshness ${refreshing ? 'inbox-freshness--refreshing' : ''}`}>
                {freshness}
              </span>
            )}
            {locationLabel(profile) && (
              <span className="inbox-masthead-location">{locationLabel(profile)}</span>
            )}
            <a className="inbox-settings-link" href="/inbox/settings" title="Edit buckets">⚙</a>
          </span>
        </div>
      </div>

      <button
        className="inbox-suggest-banner"
        onClick={() => onBucketClick('suggestEmails')}
      >
        <div className="inbox-suggest-banner-text">
          <span className="inbox-suggest-banner-label">Emails you should send</span>
          <span className="inbox-suggest-banner-hint">
            Based on what I know about you recently
          </span>
        </div>
        <span className="inbox-suggest-banner-arrow">→</span>
      </button>

      <div className="inbox-grid">
        {(order || []).map(key => (
          <BucketCard
            key={key}
            bucketKey={key}
            name={labels[key]}
            emails={buckets[key] || []}
            loading={loading}
            onClick={() => onBucketClick(key)}
            layoutId={`bucket-${key}`}
          />
        ))}
      </div>
    </div>
  );
}
