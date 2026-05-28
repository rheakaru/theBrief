export default function BriefedModal({ onClose }) {
  return (
    <div className="briefed-overlay" onClick={onClose}>
      <div className="briefed-card" onClick={e => e.stopPropagation()}>
        <div className="briefed-text">You've been Briefed.</div>
        <div className="briefed-sub">That's everything for today.</div>
        <button className="briefed-close" onClick={onClose}>dismiss</button>
      </div>
    </div>
  );
}
