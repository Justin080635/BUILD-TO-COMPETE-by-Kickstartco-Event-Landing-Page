import { eventConfig } from '../config/eventConfig';
import { useEventSettings } from '../contexts/EventSettingsContext';
import { Marquee } from './Marquee';

export function PartnersBelt() {
  const { partnersLabel } = eventConfig;
  const { partners } = useEventSettings();

  if (!partners || partners.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={partnersLabel}
      className="border-t border-white/10 bg-[#0A0A0F] py-5 sm:py-6"
    >
      <div className="mx-auto max-w-7xl px-4 text-center sm:px-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/50">
          {partnersLabel}
        </p>
      </div>

      <div className="mt-3.5">
        <Marquee
          items={partners}
          direction="ltr"
          duration={50}
          separator="◆"
          ariaLabel={partnersLabel}
          itemClassName="font-display text-sm font-semibold tracking-tight text-white/70 transition-all duration-200 hover:text-[#A78BFA] hover:drop-shadow-[0_0_14px_rgba(139,92,246,0.75)] sm:text-base"
          itemPaddingClassName="px-6 sm:px-9"
          separatorClassName="text-[10px] text-[#8B5CF6]"
        />
      </div>
    </section>
  );
}
