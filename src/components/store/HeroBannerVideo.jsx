import { useCallback, useEffect, useRef, useState } from 'react';
import { BRAND_INTRO_COMPLETE_EVENT } from '../common/BrandLoadOverlay';
import BrandLogoStage from '../common/BrandLogoStage';

export default function HeroBannerVideo({ children }) {
  const [playing, setPlaying] = useState(false);
  const stageRef = useRef(null);

  const playStage = useCallback(() => {
    setPlaying(false);
    window.requestAnimationFrame(() => {
      if (stageRef.current) {
        void stageRef.current.offsetWidth;
      }
      setPlaying(true);
    });
  }, []);

  useEffect(() => {
    const startIfReady = () => {
      if (window.__stBrandIntroDone || !document.querySelector('.brand-load-overlay')) {
        playStage();
        return true;
      }
      return false;
    };

    if (startIfReady()) return undefined;

    const handleIntroDone = () => {
      playStage();
    };

    window.addEventListener(BRAND_INTRO_COMPLETE_EVENT, handleIntroDone, { once: true });
    return () => window.removeEventListener(BRAND_INTRO_COMPLETE_EVENT, handleIntroDone);
  }, [playStage]);

  return (
    <section className="relative w-full min-h-dvh pt-20 pb-10 sm:py-24 border-b border-[#070709]/10 bg-[#f4f4f4] text-[#070709] flex items-center overflow-hidden">
      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] items-center gap-6 sm:gap-10 lg:gap-14">
          <div className="order-1 lg:order-2 flex items-center justify-center">
            <button
              type="button"
              onClick={playStage}
              aria-label="STREET.THEORYY clothing brand hanger logo — activate to replay animation"
              className="block rounded-xl bg-transparent border-0 p-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#070709]"
            >
              <BrandLogoStage
                stageRef={stageRef}
                playing={playing}
                className="brand-stage--hero"
                decorative
              />
            </button>
          </div>

          <div className="order-2 lg:order-1">
            {typeof children === 'function' ? children({ isLightHero: true }) : children}
          </div>
        </div>
      </div>
    </section>
  );
}
