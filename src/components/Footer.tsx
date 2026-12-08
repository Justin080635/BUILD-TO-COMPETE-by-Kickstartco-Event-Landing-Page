import { useRef, type MouseEvent, type PointerEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { eventConfig } from '../config/eventConfig';

const ADMIN_SHORTCUT_WINDOW_MS = 1000;
const ADMIN_SHORTCUT_TAPS = 3;
const MAX_TAP_MOVEMENT_PX = 8;
const MAX_CLUSTER_RADIUS_PX = 28;

export function Footer() {
  const { brand, footer } = eventConfig;
  const location = useLocation();
  const navigate = useNavigate();

  const pointerDownRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const validTapRef = useRef<{ x: number; y: number } | null>(null);
  const tapsRef = useRef<Array<{ time: number; x: number; y: number }>>([]);

  const handleFooterNav = (event: MouseEvent<HTMLAnchorElement>, to: string) => {
    const hashIndex = to.indexOf('#');
    if (hashIndex !== -1) {
      const targetPath = to.slice(0, hashIndex) || '/';
      const hashId = to.slice(hashIndex + 1);

      if (location.pathname === targetPath) {
        event.preventDefault();
        document.getElementById(hashId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }

      event.preventDefault();
      void navigate(`${targetPath}#${hashId}`);
    }
  };

  const resetShortcut = () => {
    pointerDownRef.current = null;
    validTapRef.current = null;
    tapsRef.current = [];
  };

  const handleCopyrightPointerDown = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') {
      resetShortcut();
      return;
    }
    pointerDownRef.current = {
      x: event.clientX,
      y: event.clientY,
      time: Date.now(),
    };
    validTapRef.current = null;
  };

  const handleCopyrightPointerUp = (event: PointerEvent<HTMLSpanElement>) => {
    const down = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!down) {
      resetShortcut();
      return;
    }

    const movement = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    const duration = Date.now() - down.time;

    // Ignore scroll gestures, drags, or text selection drags
    if (movement > MAX_TAP_MOVEMENT_PX || duration > 450) {
      resetShortcut();
      return;
    }

    validTapRef.current = { x: event.clientX, y: event.clientY };
  };

  const handleCopyrightClick = () => {
    const tapPos = validTapRef.current;
    validTapRef.current = null;

    // Only accept clicks paired with a stationary tap/click (no drag-select or scroll)
    if (!tapPos) {
      tapsRef.current = [];
      return;
    }

    const now = Date.now();
    const recent = tapsRef.current.filter((entry) => {
      if (now - entry.time > ADMIN_SHORTCUT_WINDOW_MS) return false;
      const dist = Math.hypot(tapPos.x - entry.x, tapPos.y - entry.y);
      return dist <= MAX_CLUSTER_RADIUS_PX;
    });

    recent.push({ time: now, x: tapPos.x, y: tapPos.y });
    tapsRef.current = recent;

    if (recent.length >= ADMIN_SHORTCUT_TAPS) {
      tapsRef.current = [];
      window.getSelection()?.removeAllRanges();
      void navigate('/admin');
    }
  };

  return (
    <footer className="border-t border-white/10 bg-[#0A0A0F] py-10 pb-24 text-white md:pb-10">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
        <div>
          <p className="font-display text-sm font-bold tracking-tight text-white">
            {brand.eventName}
          </p>
          <p className="mt-1 text-xs text-white/55">
            Hosted by {brand.host} · {brand.promise}
          </p>
        </div>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {footer.links.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={(e) => handleFooterNav(e, link.to)}
              className="text-xs font-medium text-white/70 transition-colors hover:text-white whitespace-nowrap"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="mx-auto mt-8 flex max-w-6xl flex-col items-start justify-between gap-3 border-t border-white/10 px-4 pt-6 text-xs text-white/50 sm:flex-row sm:items-center sm:px-6">
        <a href={`mailto:${brand.contactEmail}`} className="transition-colors hover:text-white">
          {brand.contactEmail}
        </a>
        <span
          onPointerDown={handleCopyrightPointerDown}
          onPointerUp={handleCopyrightPointerUp}
          onPointerCancel={resetShortcut}
          onClick={handleCopyrightClick}
          className="touch-manipulation"
        >
          © 2026 {brand.host}. All rights reserved.
        </span>
      </div>
    </footer>
  );
}
