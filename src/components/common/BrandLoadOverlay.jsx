import { useEffect, useState } from 'react';
import BrandLogoStage from './BrandLogoStage';

// Last animation finishes at 3.6s + (12 * 40ms) + 0.8s = 4.88s; rest briefly on final logo before fading out.
const FULL_HOLD_MS = 5050;
const FULL_FADE_MS = 450;
const REDUCED_HOLD_MS = 500;
const REDUCED_FADE_MS = 220;

export const BRAND_INTRO_COMPLETE_EVENT = 'st:brand-intro-complete';

function markIntroComplete() {
  if (typeof window === 'undefined') return;
  window.__stBrandIntroDone = true;
  window.dispatchEvent(new CustomEvent(BRAND_INTRO_COMPLETE_EVENT));
}

export default function BrandLoadOverlay() {
  const [playing, setPlaying] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let holdTimer;
    let fadeTimer;

    const triggerLeave = (fadeMs) => {
      if (!active) return;
      setLeaving(true);
      markIntroComplete();
      fadeTimer = window.setTimeout(() => {
        if (active) setDismissed(true);
      }, fadeMs);
    };

    const startSequence = () => {
      if (!active) return;
      if (!reduced) {
        setPlaying(true);
      }
      const holdMs = reduced ? REDUCED_HOLD_MS : FULL_HOLD_MS;
      const fadeMs = reduced ? REDUCED_FADE_MS : FULL_FADE_MS;

      holdTimer = window.setTimeout(() => {
        triggerLeave(fadeMs);
      }, holdMs);
    };

    const fontsReady =
      typeof document !== 'undefined' && document.fonts?.ready
        ? document.fonts.ready
        : Promise.resolve();

    fontsReady.then(startSequence, startSequence);

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        window.clearTimeout(holdTimer);
        window.clearTimeout(fadeTimer);
        triggerLeave(reduced ? REDUCED_FADE_MS : FULL_FADE_MS);
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      active = false;
      window.clearTimeout(holdTimer);
      window.clearTimeout(fadeTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (dismissed) return null;

  return (
    <div
      className={`brand-load-overlay${leaving ? ' brand-load-overlay--leaving' : ''}`}
      aria-busy={!leaving}
    >
      <BrandLogoStage playing={playing} />
    </div>
  );
}
