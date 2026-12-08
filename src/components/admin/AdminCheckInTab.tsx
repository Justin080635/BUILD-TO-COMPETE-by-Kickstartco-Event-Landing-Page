import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, Check, CheckCircle2, QrCode, Search, X } from 'lucide-react';
import {
  toggleRegistrantAttendance,
  type AdminRegistration,
} from '../../services/adminService';
import { maskEmail } from '../../utils/piiMask';
import { TICKET_NUMBER_REGEX } from '../../utils/ticketGenerator';

interface AdminCheckInTabProps {
  registrations: AdminRegistration[];
  onUpdateLocalRegistration: (updated: AdminRegistration) => void;
}

type DayKey = 'day1' | 'day2' | 'day3';

interface BarcodeDetectorResult {
  rawValue?: string;
}

interface NativeBarcodeDetector {
  detect(source: HTMLVideoElement): Promise<BarcodeDetectorResult[]>;
}

const DAY_OPTIONS: Array<{ key: DayKey; label: string; topic: string }> = [
  { key: 'day1', label: 'Day 1', topic: 'Discover' },
  { key: 'day2', label: 'Day 2', topic: 'Build' },
  { key: 'day3', label: 'Day 3', topic: 'Compete' },
];

function extractTicketFromScan(rawInput: string): string {
  const upper = rawInput.trim().toUpperCase();
  const match = upper.match(/BTC-2026-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}/);
  if (match) return match[0];
  return upper;
}

export function AdminCheckInTab({
  registrations,
  onUpdateLocalRegistration,
}: AdminCheckInTabProps) {
  const [selectedDay, setSelectedDay] = useState<DayKey>('day1');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [successFlash, setSuccessFlash] = useState<{
    name: string;
    ticketNumber: string;
    dayLabel: string;
  } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const dayCounts = useMemo(
    () => ({
      day1: registrations.filter((r) => r.attendance.day1).length,
      day2: registrations.filter((r) => r.attendance.day2).length,
      day3: registrations.filter((r) => r.attendance.day3).length,
    }),
    [registrations]
  );

  const matchedRegistrants = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const extractedTicket = extractTicketFromScan(trimmed);
    const lowerQ = trimmed.toLowerCase();

    return registrations
      .filter(
        (r) =>
          (TICKET_NUMBER_REGEX.test(extractedTicket) &&
            r.ticketNumber.toUpperCase() === extractedTicket) ||
          r.ticketNumber.toUpperCase().includes(trimmed.toUpperCase()) ||
          r.name.toLowerCase().includes(lowerQ) ||
          r.email.toLowerCase().includes(lowerQ)
      )
      .slice(0, 8);
  }, [query, registrations]);

  const checkedInTodayList = useMemo(
    () => registrations.filter((r) => r.attendance[selectedDay]).slice(0, 20),
    [registrations, selectedDay]
  );

  const handleCheckIn = async (reg: AdminRegistration, attended: boolean) => {
    if (busyId) return;
    setBusyId(reg.id);
    try {
      await toggleRegistrantAttendance(reg.id, selectedDay, attended);
      onUpdateLocalRegistration({
        ...reg,
        attendance: { ...reg.attendance, [selectedDay]: attended },
      });
      if (attended) {
        const dayObj = DAY_OPTIONS.find((d) => d.key === selectedDay);
        setSuccessFlash({
          name: reg.name,
          ticketNumber: reg.ticketNumber,
          dayLabel: dayObj?.label ?? selectedDay,
        });
        setQuery('');
      }
    } finally {
      setBusyId(null);
    }
  };

  // Stop camera cleanly
  const stopScanner = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScannerOpen(false);
  };

  useEffect(() => {
    if (!scannerOpen) return;
    let cancelled = false;
    let rafId = 0;

    const startCamera = async () => {
      setScannerError(null);
      const DetectorClass = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => NativeBarcodeDetector;
        }
      ).BarcodeDetector;

      if (!DetectorClass) {
        setScannerError(
          'Live QR scanning is not supported on this browser. Paste or type the ticket number above instead.'
        );
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setScannerError('Camera access is unavailable in this browser.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const detector = new DetectorClass({ formats: ['qr_code'] });
        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            for (const code of codes) {
              if (!code.rawValue) continue;
              const ticket = extractTicketFromScan(code.rawValue);
              if (TICKET_NUMBER_REGEX.test(ticket)) {
                setQuery(ticket);
                stopScanner();
                const match = registrations.find(
                  (r) => r.ticketNumber.toUpperCase() === ticket
                );
                if (match && !match.attendance[selectedDay]) {
                  void handleCheckIn(match, true);
                }
                return;
              }
            }
          } catch {
            // Keep scanning frame-by-frame
          }
          rafId = window.requestAnimationFrame(() => {
            void tick();
          });
        };

        rafId = window.requestAnimationFrame(() => {
          void tick();
        });
      } catch {
        setScannerError('Camera permission was denied or no camera was detected.');
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [scannerOpen, selectedDay, registrations]);

  return (
    <div className="space-y-6">
      {/* Day Selector + Live Counters */}
      <div className="grid grid-cols-3 gap-3">
        {DAY_OPTIONS.map((day) => {
          const active = selectedDay === day.key;
          return (
            <button
              key={day.key}
              type="button"
              onClick={() => setSelectedDay(day.key)}
              className={`min-h-[72px] rounded-2xl border p-3.5 text-left transition-all sm:p-4 ${
                active
                  ? 'border-[#8B5CF6] bg-[#5B21B6]/30 shadow-[0_0_24px_rgba(139,92,246,0.28)]'
                  : 'border-white/12 bg-[#12121B] hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-bold text-white sm:text-base">
                  {day.label}
                </span>
                <span className="font-mono text-lg font-bold text-[#DDD6FE] tabular-nums">
                  {dayCounts[day.key]}
                </span>
              </div>
              <p className="mt-1 text-xs text-white/55">{day.topic}</p>
            </button>
          );
        })}
      </div>

      {/* Animated Check-In Success Banner */}
      <AnimatePresence>
        {successFlash && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="flex items-center justify-between gap-3 rounded-2xl border border-[#8B5CF6] bg-[#5B21B6]/35 px-4 py-3.5"
          >
            <div className="flex items-center gap-3">
              <motion.span
                initial={{ scale: 0.4, rotate: -18 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#8B5CF6] text-white shadow-[0_0_20px_rgba(139,92,246,0.85)]"
              >
                <Check className="h-5 w-5" aria-hidden="true" />
              </motion.span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {successFlash.name} checked in for {successFlash.dayLabel}
                </p>
                <p className="font-mono text-xs text-[#DDD6FE]">{successFlash.ticketNumber}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSuccessFlash(null)}
              aria-label="Dismiss check-in banner"
              className="text-white/65 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scanner / Lookup Box */}
      <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Check in attendee ({DAY_OPTIONS.find((d) => d.key === selectedDay)?.label})
            </h2>
            <p className="text-xs text-white/55">
              Type or paste a ticket number, attendee name, or scan their pass QR code
            </p>
          </div>

          <button
            type="button"
            onClick={() => (scannerOpen ? stopScanner() : setScannerOpen(true))}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#8B5CF6]/45 bg-[#5B21B6]/30 px-4 text-xs font-semibold text-white hover:bg-[#5B21B6]/55"
          >
            {scannerOpen ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Close camera</span>
              </>
            ) : (
              <>
                <Camera className="h-4 w-4 text-[#DDD6FE]" aria-hidden="true" />
                <span>Scan QR</span>
              </>
            )}
          </button>
        </div>

        {scannerOpen && (
          <div className="mt-4 overflow-hidden rounded-2xl border border-white/15 bg-[#0A0A0F] p-3">
            {scannerError ? (
              <p className="py-6 text-center text-xs text-[#DDD6FE]">{scannerError}</p>
            ) : (
              <div className="relative mx-auto max-w-sm overflow-hidden rounded-xl">
                <video ref={videoRef} playsInline muted className="w-full rounded-xl" />
              </div>
            )}
          </div>
        )}

        <div className="relative mt-4">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="BTC-2026-XXXXXX, ticket URL, or attendee name..."
            className="min-h-[50px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] pl-10 pr-4 font-mono text-sm text-white outline-none placeholder:font-sans placeholder:text-white/40 focus:border-[#8B5CF6]"
          />
        </div>

        {/* Lookup Results */}
        {query.trim().length > 0 && (
          <div className="mt-4 divide-y divide-white/10 rounded-xl border border-white/12 bg-[#0A0A0F]">
            {matchedRegistrants.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-white/55">
                No registrant found matching “{query.trim()}”.
              </div>
            ) : (
              matchedRegistrants.map((reg) => {
                const alreadyChecked = reg.attendance[selectedDay];
                return (
                  <div
                    key={reg.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{reg.name}</p>
                      <p className="text-xs text-white/60">
                        <span className="font-mono text-[#A78BFA]">{reg.ticketNumber}</span> ·{' '}
                        {maskEmail(reg.email)}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busyId === reg.id}
                      onClick={() => handleCheckIn(reg, !alreadyChecked)}
                      className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
                        alreadyChecked
                          ? 'border border-[#8B5CF6] bg-[#5B21B6]/35 text-[#DDD6FE]'
                          : 'bg-gradient-to-b from-[#9F7AEA] to-[#5B21B6] text-white'
                      }`}
                    >
                      {alreadyChecked ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
                          <span>Attended (tap to undo)</span>
                        </>
                      ) : (
                        <>
                          <QrCode className="h-4 w-4" aria-hidden="true" />
                          <span>Mark attended</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* Checked-in Attendees for Selected Day */}
      <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-white">
            Checked in · {DAY_OPTIONS.find((d) => d.key === selectedDay)?.label}
          </h3>
          <span className="font-mono text-xs text-[#A78BFA] tabular-nums">
            {dayCounts[selectedDay]} / {registrations.length}
          </span>
        </div>

        {checkedInTodayList.length === 0 ? (
          <p className="mt-4 text-xs text-white/55">
            No attendees checked in for {DAY_OPTIONS.find((d) => d.key === selectedDay)?.label} yet.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-white/8">
            {checkedInTodayList.map((reg) => (
              <div key={reg.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">{reg.name}</p>
                  <p className="font-mono text-white/55">{reg.ticketNumber}</p>
                </div>
                <span className="inline-flex items-center gap-1 font-medium text-[#A78BFA]">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Present</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
