import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDownRight, ArrowLeft, Loader2, Ticket } from 'lucide-react';
import { eventConfig } from '../../config/eventConfig';
import { useEventSettings } from '../../contexts/EventSettingsContext';
import {
  fetchPublicTicket,
  type PublicTicketRecord,
} from '../../services/registrationService';
import { setAttributionRefIfEmpty } from '../../utils/attribution';
import { persistReferredBy } from '../../utils/ticketGenerator';
import { SEO } from '../SEO';
import { VirtualTicketCard } from './VirtualTicketCard';

interface PublicTicketPageProps {
  ticketNumber?: string;
}

export function PublicTicketPage({ ticketNumber: ticketNumberProp }: PublicTicketPageProps) {
  const { number: routeTicketParam } = useParams<{ number: string }>();
  const rawTicketNumber = ticketNumberProp ?? routeTicketParam ?? '';
  const { registration, brand } = eventConfig;
  const settings = useEventSettings();
  const [ticket, setTicket] = useState<PublicTicketRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const normalizedTicketNumber = rawTicketNumber.trim().toUpperCase();

  useEffect(() => {
    if (!normalizedTicketNumber) return;

    persistReferredBy(normalizedTicketNumber);
    setAttributionRefIfEmpty(normalizedTicketNumber);

    let cancelled = false;
    setLoading(true);
    setError(false);

    void fetchPublicTicket(normalizedTicketNumber)
      .then((result) => {
        if (!cancelled) {
          setTicket(result);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [normalizedTicketNumber]);

  const referralRegisterHref = `/?ref=${encodeURIComponent(normalizedTicketNumber)}#register`;
  const seoTitle = ticket?.firstName
    ? `${ticket.firstName}'s Pass (${ticket.ticketNumber}) | ${brand.eventName}`
    : `Ticket ${normalizedTicketNumber} | ${brand.eventName}`;
  const seoDescription = ticket?.firstName
    ? `${ticket.firstName} saved a free seat for ${brand.eventName} by ${brand.host}. Starts 14 Dec 2026 · Free 3-day virtual conference.`
    : `Official virtual pass for ${brand.eventName} by ${brand.host}. Starts 14 Dec 2026 · Free 3-day virtual conference.`;

  return (
    <>
      <SEO
        title={seoTitle}
        description={seoDescription}
        path={`/ticket/${normalizedTicketNumber}`}
        image={registration.ticket.ogImagePath}
        noindex
      />
      <section className="relative overflow-hidden bg-[#0A0A0F] py-14 text-white sm:py-20">
      {/* Background dot-grid + radial glow */}
      <div
        aria-hidden="true"
        className="dot-grid-bg pointer-events-none absolute inset-0 opacity-45 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_78%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[620px] -translate-x-1/2 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.22)_0%,transparent_72%)] blur-2xl"
      />

      <div className="relative z-10 mx-auto max-w-2xl px-4 sm:px-6">
        <Link
          to="/"
          className="inline-flex min-h-[40px] items-center gap-2 text-xs font-semibold text-[#DDD6FE]/80 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to {brand.eventName}</span>
        </Link>

        {loading ? (
          <div className="mt-8 flex min-h-[340px] flex-col items-center justify-center rounded-[28px] border border-white/15 bg-[#12121B] p-8 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#8B5CF6]" aria-hidden="true" />
            <p className="mt-4 text-sm text-white/70">Loading pass {normalizedTicketNumber}...</p>
          </div>
        ) : error || !ticket ? (
          <div className="mt-8 rounded-[28px] border border-white/15 bg-[#12121B] p-8 text-center sm:p-10">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#5B21B6]/30 text-[#A78BFA]">
              <Ticket className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold text-white sm:text-3xl">
              {registration.ticket.publicNotFoundTitle}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-white/75 sm:text-base">
              {registration.ticket.publicNotFoundBody}
            </p>
            <Link
              to="/#register"
              className="cta-glow mt-7 inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-[#C4B5FD]/45 bg-gradient-to-b from-[#9F7AEA] via-[#7C3AED] to-[#5B21B6] px-7 py-3.5 text-sm font-semibold text-white"
            >
              <span>{registration.ticket.publicInviteCta}</span>
              <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#A78BFA]">
                {brand.host} Presents · {settings.dateLabel}
              </p>
              <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                {ticket.firstName} is attending {brand.eventName}.
              </h1>
            </div>

            {/* Public pass strictly displays FIRST NAME ONLY + ticket number */}
            <VirtualTicketCard
              attendeeName={ticket.firstName}
              ticketNumber={ticket.ticketNumber}
              isPublicView
            />

            {/* Invite CTA for anyone viewing the shared ticket */}
            <div className="rounded-[28px] border border-[#8B5CF6]/35 bg-[#12121B] p-7 text-center sm:p-8">
              <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                {registration.ticket.publicInviteTitle} {ticket.firstName}.
              </h2>
              <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-white/75">
                {registration.ticket.publicInviteSubtitle}
              </p>
              <Link
                to={referralRegisterHref}
                onClick={() => persistReferredBy(ticket.ticketNumber)}
                className="cta-glow mt-6 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-[#C4B5FD]/45 bg-gradient-to-b from-[#9F7AEA] via-[#7C3AED] to-[#5B21B6] px-7 py-3.5 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-transform duration-150 hover:-translate-y-0.5 sm:w-auto"
              >
                <span>{registration.ticket.publicInviteCta}</span>
                <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
      </div>
      </section>
    </>
  );
}
