import { useEffect, useRef, useState } from 'react';
import { mountHeroChess3D } from './heroChess3d/chessScene';

interface HeroChess3DBackgroundProps {
  isPhoneFrame?: boolean;
  shouldReduceMotion?: boolean;
}

export function HeroChess3DBackground({
  isPhoneFrame = false,
  shouldReduceMotion = false,
}: HeroChess3DBackgroundProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const mediaReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const reduceMotion = Boolean(shouldReduceMotion || mediaReduced);

    let cleanup: (() => void) | null = null;
    try {
      setWebglUnavailable(false);
      cleanup = mountHeroChess3D(container, {
        isPhoneFrame,
        reduceMotion,
        onContextLost: () => setWebglUnavailable(true),
        onContextRestored: () => setWebglUnavailable(false),
      });
    } catch {
      setWebglUnavailable(true);
    }

    return () => {
      cleanup?.();
    };
  }, [isPhoneFrame, shouldReduceMotion]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#050508]"
    >
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Graceful fallback surface if WebGL is unavailable or context is lost */}
      {webglUnavailable && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 70% 50% at 55% 65%, rgba(124, 58, 237, 0.24) 0%, rgba(17, 17, 26, 0.7) 48%, #050508 100%)',
          }}
        />
      )}

      {/* Top and center dark gradient scrim so headline, CTA and countdown card stay legible */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: isPhoneFrame
            ? 'linear-gradient(to bottom, rgba(10,10,15,0.92) 0%, rgba(10,10,15,0.68) 34%, rgba(10,10,15,0.38) 64%, rgba(10,10,15,0.88) 100%)'
            : 'linear-gradient(to bottom, rgba(10,10,15,0.90) 0%, rgba(10,10,15,0.52) 32%, rgba(10,10,15,0.22) 60%, rgba(10,10,15,0.82) 100%)',
        }}
      />

      {/* Focused radial center scrim directly behind the typography block */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: isPhoneFrame
            ? 'radial-gradient(ellipse 90% 56% at 50% 42%, rgba(10,10,15,0.64) 0%, rgba(10,10,15,0.28) 60%, transparent 100%)'
            : 'radial-gradient(ellipse 56% 52% at 50% 42%, rgba(10,10,15,0.58) 0%, rgba(10,10,15,0.24) 58%, transparent 100%)',
        }}
      />

      {/* Soft lateral & bottom perimeter vignette fading seamlessly into #0A0A0F */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(to right, #0A0A0F 0%, transparent 14%, transparent 86%, #0A0A0F 100%), linear-gradient(to top, #0A0A0F 0%, transparent 16%)',
        }}
      />
    </div>
  );
}
