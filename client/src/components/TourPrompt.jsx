export default function TourPrompt({ onAccept, onDecline }) {
  return (
    <div className="tour-prompt-overlay">
      <div className="tour-prompt-card">
        <div className="tour-prompt-title">New here?</div>
        <div className="tour-prompt-body">
          Take a quick tour to see everything The Brief can do — location, topics, chips, and more.
        </div>
        <div className="tour-prompt-actions">
          <button className="tour-prompt-accept" onClick={onAccept}>Show me around →</button>
          <button className="tour-prompt-decline" onClick={onDecline}>Maybe later</button>
        </div>
      </div>
    </div>
  );
}
