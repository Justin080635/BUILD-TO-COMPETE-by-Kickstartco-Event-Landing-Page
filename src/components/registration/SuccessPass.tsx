import { motion, useReducedMotion } from 'motion/react';
import { ExternalLink, Mail } from 'lucide-react';
import { eventConfig } from '../../config/eventConfig';
import { useEventSettings } from '../../contexts/EventSettingsContext';
import { VirtualTicketCard } from '../ticket/VirtualTicketCard';

interface SuccessPassProps {
  fullName: string;
  email: string;
  ticketNumber: string;
}

const PURPLE_PARTICLES = [
  { x: -120, y: -70, size: 7, delay: 0.02 },
  { x: -75, y: -110, size: 5, delay: 0.05 },
  { x: -20, y: -125, size: 8, delay: 0.03 },
  { x: 35, y: -118, size: 6, delay: 0.06 },
  { x: 90, y: -96, size: 7, delay: 0.04 },
  { x: 132, y: -58, size: 5, delay: 0.07 },
  { x: -138, y: 12, size: 6, delay: 0.08 },
  { x: 142, y: 18, size: 6, delay: 0.05 },
  { x: -96, y: 82, size: 5, delay: 0.09 },
  { x: 102, y: 76, size: 5, delay: 0.08 },
];

export function SuccessPass({ fullName, email, ticketNumber }: SuccessPassProps) {
  const { registration } = eventConfig;
  const settings = useEventSettings();
  const shouldReduceMotion = useReducedMotion();
  const firstName = fullName.trim().split(/\s+/)[0] || 'Founder';

  return (
    <div className="relative space-y-6">
      {/* Confetti-free soft purple particle burst */}
      {!shouldReduceMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-10 z-30 -translate-x-1/2"
        >
          {PURPLE_PARTICLES.map((p, idx) => (
            <motion.span
              key={idx}
              initial={{ x: 0, y: 0, scale: 0.2, opacity: 0.95 }}
              animate={{ x: p.x, y: p.y, scale: 1.15, opacity: 0 }}
              transition={{
                duration: 0.9,
                delay: p.delay,
                ease: [0.16, 1, 0.3, 1],
              }}
              style={{ width: p.size, height: p.size }}
              className={`absolute rounded-full ${
                idx % 3 === 0
                  ? 'bg-[#8B5CF6] shadow-[0_0_12px_rgba(139,92,246,0.9)]'
                  : idx % 3 === 1
                  ? 'bg-[#DDD6FE]'
                  : 'bg-[#5B21B6]'
              }`}
            />
          ))}
        </div>
      )}

      {/* Greeting + Email Notice */}
      <div className="text-center">
        <h3 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          {registration.success.greetingPrefix}{' '}
          <span className="text-[#A78BFA]">{firstName}.</span>
        </h3>
        <div className="mt-2.5 flex items-center justify-center gap-2 text-xs text-white/75 sm:text-sm">
          <Mail className="h-4 w-4 shrink-0 text-[#A78BFA]" aria-hidden="true" />
          <p>
            {registration.success.emailNoticePrefix}{' '}
            <span className="font-semibold text-white">{email}</span>.
          </p>
        </div>
      </div>

      {/* Holographic Virtual Ticket Pass */}
      <VirtualTicketCard attendeeName={fullName} ticketNumber={ticketNumber} />

      {/* Primary Community CTA */}
      <a
        href={settings.whatsappCommunityUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="cta-glow inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-[#C4B5FD]/45 bg-gradient-to-b from-[#9F7AEA] via-[#7C3AED] to-[#5B21B6] px-6 py-3.5 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-transform duration-150 hover:-translate-y-0.5"
      >
        <span>{registration.whatsappCtaLabel}</span>
        <ExternalLink className="h-4 w-4" aria-hidden="true" />
      </a>
    </div>
  );
}
