import { useEffect, useMemo, useRef, useState } from 'react';
import { HERO_VIDEO_URL } from '../../config/store';

const LOCAL_ASSET_VIDEOS = import.meta.glob('../../assets/*.{mp4,webm,mov}', {
  eager: true,
  import: 'default',
});

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function HeroBannerVideo({ children }) {
  const videoRef = useRef(null);
  const [videoFailed, setVideoFailed] = useState(false);

  const videoSrc = useMemo(() => {
    if (HERO_VIDEO_URL) return HERO_VIDEO_URL;
    const localMatch = Object.values(LOCAL_ASSET_VIDEOS)[0];
    return typeof localMatch === 'string' ? localMatch : '';
  }, []);

  const hasVideo = Boolean(videoSrc) && !videoFailed;
  const shouldAutoPlay = !prefersReducedMotion();

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !hasVideo) return;

    if (shouldAutoPlay) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [hasVideo, shouldAutoPlay]);

  return (
    <section
      className={`relative w-full min-h-[calc(100dvh-4rem)] border-b border-line flex items-center overflow-hidden ${
        hasVideo ? 'bg-ink text-canvas' : 'bg-surface text-ink'
      }`}
    >
      {hasVideo ? (
        <>
          <video
            ref={videoRef}
            src={videoSrc}
            autoPlay={shouldAutoPlay}
            muted
            playsInline
            preload="auto"
            aria-label="STREET.THEORYY full-screen hero lookbook video"
            onEnded={(e) => e.currentTarget.pause()}
            onError={() => setVideoFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/40 to-black/45"
          />
        </>
      ) : null}

      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 py-16 sm:py-24">
        {typeof children === 'function' ? children({ isVideoActive: hasVideo }) : children}
      </div>
    </section>
  );
}
