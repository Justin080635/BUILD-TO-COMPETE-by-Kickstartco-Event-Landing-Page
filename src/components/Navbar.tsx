import { useState, type MouseEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { eventConfig } from '../config/eventConfig';

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleLinkNavigation = (event: MouseEvent<HTMLAnchorElement>, to: string) => {
    setMobileMenuOpen(false);
    const hashIndex = to.indexOf('#');

    if (hashIndex !== -1) {
      const targetPath = to.slice(0, hashIndex) || '/';
      const hashId = to.slice(hashIndex + 1);

      if (location.pathname === targetPath) {
        event.preventDefault();
        const target = document.getElementById(hashId);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        return;
      }

      event.preventDefault();
      void navigate(`${targetPath}#${hashId}`);
    }
  };

  const isActiveRoute = (to: string) => {
    if (to.includes('#')) return false;
    return location.pathname === to;
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0A0A0F]/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 md:h-16">
        <Link
          to="/"
          onClick={() => setMobileMenuOpen(false)}
          className="font-display text-sm font-bold tracking-tight text-white whitespace-nowrap shrink-0 sm:text-base"
        >
          {eventConfig.brand.eventName}
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
          {eventConfig.navigation.links.map((link) => {
            const active = isActiveRoute(link.to);
            return (
              <Link
                key={link.to}
                to={link.to}
                onClick={(e) => handleLinkNavigation(e, link.to)}
                className={`text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-white underline decoration-[#8B5CF6] decoration-2 underline-offset-4'
                    : 'text-white/75 hover:text-white hover:underline hover:underline-offset-4'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/#register"
            onClick={(e) => handleLinkNavigation(e, '/#register')}
            className="hidden rounded-xl bg-[#5B21B6] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#8B5CF6] whitespace-nowrap shrink-0 md:inline-flex"
          >
            {eventConfig.navigation.primaryCta}
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 text-white transition-colors hover:bg-white/10 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-white/10 bg-[#0A0A0F] px-4 py-5 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
            {eventConfig.navigation.links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={(e) => handleLinkNavigation(e, link.to)}
                className="flex min-h-[44px] items-center rounded-xl px-3 text-sm font-medium text-white/85 transition-colors hover:bg-white/5 hover:text-white"
              >
                {link.label}
              </Link>
            ))}
            <Link
              to="/#register"
              onClick={(e) => handleLinkNavigation(e, '/#register')}
              className="mt-2 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gradient-to-r from-[#5B21B6] to-[#8B5CF6] px-5 py-2.5 text-sm font-semibold text-white"
            >
              {eventConfig.navigation.primaryCta}
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
