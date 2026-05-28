import Home from '../Home.jsx';

export default function BriefWidget({ authed, onAuthRequired }) {
  return (
    <div className="brief-widget">
      <Home authed={authed} onAuthRequired={onAuthRequired} embedded={true} />
    </div>
  );
}
