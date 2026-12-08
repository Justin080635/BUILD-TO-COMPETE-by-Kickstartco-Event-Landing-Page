import { useEffect, useRef, useState } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';
import {
  CalendarPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Share2,
} from 'lucide-react';
import { eventConfig } from '../../config/eventConfig';
import { useEventSettings } from '../../contexts/EventSettingsContext';
import { generateConferenceIcs } from '../../utils/registrationValidation';
import { generateQrDataUrl, renderTicketPngBlob } from '../../utils/ticketGenerator';

interface VirtualTicketCardProps {
  attendeeName: string;
  ticketNumber: string;
  isPublicView?: boolean;
}

export function VirtualTicketCard({
  attendeeName,
  ticketNumber,
  isPublicView = false,
}: VirtualTicketCardProps) {
  const { registration, brand } = eventConfig;
  const settings = useEventSettings();
  const shouldReduceMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle');

  // Cursor / device-tilt holographic shimmer coordinates (0..100%)
  const rawX = useMotionValue(50);
  const rawY = useMotionValue(35);
  const smoothX = useSpring(rawX, { stiffness: 140, damping: 24 });
  const smoothY = useSpring(rawY, { stiffness: 140, damping: 24 });

  const shimmerBackground = useMotionTemplate`radial-gradient(420px circle at ${smoothX}% ${smoothY}%, rgba(221, 214, 254, 0.22), rgba(139, 92, 246, 0.14) 38%, transparent 72%)`;

  const ticketPath = `/ticket/${ticketNumber}`;
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${ticketPath}?ref=${encodeURIComponent(ticketNumber)}`
      : `${ticketPath}?ref=${encodeURIComponent(ticketNumber)}`;

  const qrTargetUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${ticketPath}`
      : ticketNumber;

  useEffect(() => {
    let cancelled = false;
    void generateQrDataUrl(qrTargetUrl).then((url) => {
      if (!cancelled) {
        setQrDataUrl(url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [qrTargetUrl]);

  // Passive device tilt shimmer on supported mobile browsers
  useEffect(() => {
    if (shouldReduceMotion || typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      return;
    }

    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (event.gamma === null || event.beta === null) return;
      const clampedX = Math.max(-35, Math.min(35, event.gamma));
      const clampedY = Math.max(-35, Math.min(35, event.beta - 35));
      rawX.set(((clampedX + 35) / 70) * 100);
      rawY.set(((clampedY + 35) / 70) * 100);
    };

    window.addEventListener('deviceorientation', handleOrientation, { passive: true });
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, [rawX, rawY, shouldReduceMotion]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (shouldReduceMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    rawX.set(Math.max(0, Math.min(100, xPct)));
    rawY.set(Math.max(0, Math.min(100, yPct)));
  };

  const handlePointerLeave = () => {
    if (shouldReduceMotion) return;
    rawX.set(50);
    rawY.set(35);
  };

  const createPngBlob = async (): Promise<Blob> => {
    const qr = qrDataUrl || (await generateQrDataUrl(qrTargetUrl));
    return renderTicketPngBlob({
      attendeeName,
      ticketNumber,
      qrDataUrl: qr,
      dateLabel: settings.dateLabel,
      timeLabel: settings.timeLabel,
      eventName: brand.eventName,
      hostName: brand.host,
      accessBadge: registration.ticket.accessBadge,
    });
  };

  const handleDownloadPng = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const blob = await createPngBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `build-to-compete-${ticketNumber}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    const shareText = `${registration.shareText} ${shareUrl}`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        const blob = await createPngBlob();
        const file = new File([blob], `build-to-compete-${ticketNumber}.png`, {
          type: 'image/png',
        });

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: registration.shareTitle,
            text: registration.shareText,
            url: shareUrl,
            files: [file],
          });
          return;
        }

        await navigator.share({
          title: registration.shareTitle,
          text: registration.shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // Fall back to clipboard if user cancels or platform blocks file share
      }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      setShareStatus('copied');
      window.setTimeout(() => setShareStatus('idle'), 2600);
    } catch {
      setShareStatus('idle');
    }
  };

  const handleCopyTicketNumber = async () => {
    try {
      await navigator.clipboard.writeText(ticketNumber);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2200);
    } catch {
      setCopiedId(false);
    }
  };

  const handleDownloadIcs = () => {
    const icsContent = generateConferenceIcs(
      registration.calendarSessions,
      brand.eventName,
      brand.host
    );
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'build-to-compete-2026.ics';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -26, scaleY: 0.9 }}
      animate={{ opacity: 1, y: 0, scaleY: 1 }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      className="relative origin-top overflow-hidden rounded-[28px] border border-[#8B5CF6]/55 bg-[#0A0A0F] shadow-[0_0_0_1px_rgba(167,139,250,0.22),0_28px_90px_rgba(91,33,182,0.45)]"
    >
      {/* Subtle dot-grid texture inside ticket */}
      <div
        aria-hidden="true"
        className="dot-grid-bg pointer-events-none absolute inset-0 opacity-30"
      />

      {/* Holographic shimmer tracking cursor or device tilt */}
      {!shouldReduceMotion && (
        <motion.div
          aria-hidden="true"
          style={{ background: shimmerBackground }}
          className="pointer-events-none absolute inset-0 z-10 mix-blend-screen"
        />
      )}

      {/* Top Ticket Header */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-[#5B21B6]/20 px-6 py-4 sm:px-8">
        <span className="font-display text-xs font-bold tracking-wider text-[#DDD6FE]">
          {brand.eventName}
        </span>
        <span className="text-xs font-semibold text-[#A78BFA]">
          {registration.ticket.accessBadge}
        </span>
      </div>

      {/* Upper Pass Body */}
      <div className="relative z-20 p-6 sm:p-8">
        <div className="grid gap-6 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#A78BFA]">
              {isPublicView ? 'Verified Attendee Pass' : `${brand.host} Presents`}
            </p>
            <p className="mt-2 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {attendeeName}
            </p>

            <div className="mt-5">
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/50">
                Ticket Number
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-2xl font-bold tracking-wider text-[#DDD6FE] tabular-nums sm:text-3xl">
                  {ticketNumber}
                </span>
                <button
                  type="button"
                  onClick={handleCopyTicketNumber}
                  aria-label="Copy ticket number"
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-white/80 transition-colors hover:border-[#8B5CF6]/60 hover:bg-[#5B21B6]/30 hover:text-white"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                      <span>{registration.ticket.copiedNumberLabel}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                      <span>{registration.ticket.copyNumberLabel}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="sm:col-span-4 sm:text-right">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/50">
              Schedule
            </p>
            <p className="mt-1 text-sm font-semibold text-white">{settings.dateLabel}</p>
            <p className="mt-0.5 text-xs text-[#DDD6FE]/80">{settings.timeLabel}</p>
          </div>
        </div>
      </div>

      {/* Perforated Divider with Side Cutouts */}
      <div className="relative z-20 flex items-center">
        <span
          aria-hidden="true"
          className="-ml-3 h-6 w-6 shrink-0 rounded-full border border-[#8B5CF6]/45 bg-[#0A0A0F]"
        />
        <div className="w-full border-t border-dashed border-[#8B5CF6]/45" />
        <span
          aria-hidden="true"
          className="-mr-3 h-6 w-6 shrink-0 rounded-full border border-[#8B5CF6]/45 bg-[#0A0A0F]"
        />
      </div>

      {/* Lower Stub: QR Code + Actions */}
      <div className="relative z-20 bg-[#11111A]/85 p-6 sm:p-8">
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
          {/* QR Frame */}
          <div className="shrink-0 rounded-2xl border border-white/20 bg-white p-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for ticket ${ticketNumber}`}
                className="h-28 w-28 sm:h-32 sm:w-32"
              />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center bg-white text-[#0A0A0F] sm:h-32 sm:w-32">
                <Loader2 className="h-6 w-6 animate-spin text-[#5B21B6]" aria-hidden="true" />
              </div>
            )}
          </div>

          {/* Actions Grid */}
          <div className="w-full flex-1 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-white/70">{registration.ticket.qrCaption}</p>
              {!isPublicView && (
                <a
                  href={ticketPath}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#A78BFA] hover:text-[#DDD6FE]"
                >
                  <span>Open pass link</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={downloading}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-semibold text-[#0A0A0F] transition-colors hover:bg-[#F5F3FF] disabled:opacity-60 sm:text-sm"
              >
                {downloading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#5B21B6]" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4 text-[#5B21B6]" aria-hidden="true" />
                )}
                <span>
                  {downloading
                    ? registration.ticket.downloadingLabel
                    : registration.ticket.downloadLabel}
                </span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[#8B5CF6]/45 bg-[#5B21B6]/35 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#5B21B6]/60 sm:text-sm"
              >
                {shareStatus === 'copied' ? (
                  <>
                    <Check className="h-4 w-4 text-[#DDD6FE]" aria-hidden="true" />
                    <span>{registration.ticket.shareLinkCopiedLabel}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4 text-[#DDD6FE]" aria-hidden="true" />
                    <span>{registration.shareCtaLabel}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadIcs}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10 sm:col-span-2 sm:text-sm"
              >
                <CalendarPlus className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
                <span>{registration.calendarCtaLabel}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
