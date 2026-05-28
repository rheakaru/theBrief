import { useEffect } from 'react';

export default function Toast({ msg, onDone }) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDone();
    }, 3000);
    return () => clearTimeout(timer);
  }, [msg, onDone]);

  return (
    <div className="toast">
      {msg}
    </div>
  );
}
