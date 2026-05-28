import { motion } from 'framer-motion';

function getDepthClass(count) {
  if (count <= 2) return '';
  if (count <= 10) return 'bucket-card--depth-1';
  if (count <= 25) return 'bucket-card--depth-2';
  return 'bucket-card--depth-3';
}

export default function BucketCard({ bucketKey, name, emails, loading, onClick, layoutId }) {
  const isSuggest = bucketKey === 'suggestEmails';
  const total = emails.length;
  const unread = emails.filter(e => e.isUnread).length;
  const depth = isSuggest ? '' : getDepthClass(total);
  const clickable = isSuggest || (!loading && total > 0);

  return (
    <motion.div
      className={`bucket-card ${depth} ${loading ? 'bucket-card--loading' : ''} ${isSuggest ? 'bucket-card--suggest' : ''}`}
      onClick={() => clickable && onClick()}
      layoutId={layoutId}
      whileHover={clickable ? { scale: 1.03 } : {}}
      whileTap={clickable ? { scale: 0.98 } : {}}
      style={{ cursor: clickable ? 'pointer' : 'default' }}
    >
      <span className="bucket-card-name">{name}</span>
      {isSuggest ? (
        <span className="bucket-card-arrow">→</span>
      ) : loading ? (
        <span className="bucket-card-loading-text">loading…</span>
      ) : (
        <span className="bucket-card-count">{total}</span>
      )}
      {unread > 0 && !loading && !isSuggest && (
        <span className="unread-badge">{unread}</span>
      )}
    </motion.div>
  );
}
