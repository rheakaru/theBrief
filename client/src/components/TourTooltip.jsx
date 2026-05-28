import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';

export default function TourTooltip({ targetId, title, body, step, total, onNext, onSkip, isLast }) {
  const [pos, setPos] = useState(null);

  useEffect(() => {
    let attempts = 0;

    function compute() {
      const el = document.getElementById(targetId);
      if (!el) {
        if (attempts < 15) { attempts++; setTimeout(compute, 80); }
        return;
      }

      const rect = el.getBoundingClientRect();

      // On iOS Safari, getBoundingClientRect() is relative to the layout viewport
      // but position:fixed is relative to the visual viewport. Use visualViewport
      // offsets to bridge the gap (they're 0 on desktop, non-zero when the
      // address bar shifts things on mobile).
      const vvp = window.visualViewport;
      const viewW = vvp ? vvp.width  : window.innerWidth;
      const viewH = vvp ? vvp.height : window.innerHeight;
      const offsetX = vvp ? vvp.offsetLeft : 0;
      const offsetY = vvp ? vvp.offsetTop  : 0;

      // Translate rect into visual-viewport space
      const adjTop    = rect.top    - offsetY;
      const adjBottom = rect.bottom - offsetY;
      const adjLeft   = rect.left   - offsetX;

      const tooltipH = 180;
      const placement = (viewH - adjBottom) >= tooltipH + 16 ? 'bottom' : 'top';

      setPos({ adjTop, adjBottom, adjLeft, rectWidth: rect.width, placement, viewW });
    }

    setPos(null);
    compute();

    window.addEventListener('resize', compute);
    window.addEventListener('scroll', compute, true);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', compute);
      window.visualViewport.addEventListener('scroll', compute);
    }
    return () => {
      window.removeEventListener('resize', compute);
      window.removeEventListener('scroll', compute, true);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', compute);
        window.visualViewport.removeEventListener('scroll', compute);
      }
    };
  }, [targetId]);

  if (!pos) return null;

  const { adjTop, adjBottom, adjLeft, rectWidth, placement, viewW } = pos;
  const TW = Math.min(280, viewW - 24);
  const gap = 14;

  const left = Math.max(12, Math.min(
    adjLeft + rectWidth / 2 - TW / 2,
    viewW - TW - 12
  ));

  const top = placement === 'bottom'
    ? adjBottom + gap
    : adjTop - gap;

  const arrowLeft = Math.max(10, Math.min(
    adjLeft + rectWidth / 2 - left - 8,
    TW - 26
  ));

  return createPortal(
    <>
      {/* Spotlight */}
      <div style={{
        position: 'fixed',
        top: adjTop - 5,
        left: adjLeft - 5,
        width: rectWidth + 10,
        height: (adjBottom - adjTop) + 10,
        borderRadius: 6,
        boxShadow: '0 0 0 9999px rgba(0,0,0,0.45)',
        zIndex: 598,
        pointerEvents: 'none',
      }} />

      {/* Tooltip box */}
      <div
        className="tour-tooltip"
        style={{
          position: 'fixed',
          top,
          left,
          width: TW,
          transform: placement === 'top' ? 'translateY(-100%)' : undefined,
          zIndex: 600,
        }}
      >
        <div className={`tour-arrow tour-arrow-${placement}`} style={{ left: arrowLeft }} />
        <div className="tour-step-count">{step} of {total}</div>
        <div className="tour-title">{title}</div>
        <div className="tour-body">{body}</div>
        <div className="tour-actions">
          <button className="tour-skip-btn" onClick={onSkip}>skip tour</button>
          <button className="tour-next-btn" onClick={onNext}>
            {isLast ? 'done ✓' : 'next →'}
          </button>
        </div>
      </div>
    </>,
    document.body
  );
}
