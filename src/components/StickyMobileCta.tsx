import { useEffect, useState, type MouseEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { eventConfig } from '../config/eventConfig';
import { useEventSettings } from '../contexts/EventSettingsContext';

export function StickyMobileCta() {
  const [visible, setVisible] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const settings = useEventSettings();

  const isHiddenRoute =
    location.pathname.startsWith('/ticket/') || location.pathname.startsWith('/admin');
  const isHome = location.pathname === '/';

  useEffect(() => {
    if (isHiddenRoute || !settings.registrationOpen) {
      setVisible(false);
      return;
    }

    const handleScroll = () => {
      if (!isHome) {
        setVisible(window.scrollY > 140);
        return;
      }

      const registerEl = document.getElementById('register');
      const pastHero = window.scrollY > 440;
      let nearRegister = false;

      if (registerEl) {
        const rect = registerEl.getBoundingClientRect();
        nearRegister = rect.top < window.innerHeight * 0.85;
      }

      setVisible(pastHero && !nearRegister);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isHome, isHiddenRoute, location.pathname, settings.registrationOpen]);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isHome) {
      event.preventDefault();
      document.getElementById('register')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    event.preventDefault();
    void navigate('/#register');
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/15 bg-[#0A0A0F]/92 px-4 py-2 backdrop-blur-md md:hidden">
      <div className="mx-auto flex max-w-md items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-xs font-bold text-white">
            {eventConfig.brand.eventName}
          </p>
          <p className="truncate text-[11px] text-[#DDD6FE]/80">
            {settings.dateLabel} · Free
          </p>
        </div>

        <Link
          to="/#register"
          onClick={handleClick}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B21B6] to-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
        >
          {eventConfig.stickyMobileCta.label}
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
