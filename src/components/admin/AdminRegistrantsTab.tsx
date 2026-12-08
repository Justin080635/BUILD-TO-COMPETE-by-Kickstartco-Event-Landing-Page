import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Pencil,
  Search,
  Send,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import type { StageOption } from '../../config/eventConfig';
import {
  deleteRegistrantAndTicket,
  exportRegistrationsViaServer,
  queueAdminResendAction,
  recordAuditLogEntry,
  toggleRegistrantAttendance,
  updateRegistrantDetails,
  type AdminRegistration,
  type AdminRole,
  type AuditLogRecord,
  type ConfirmationResendRecord,
  type EmailLogRecord,
} from '../../services/adminService';
import { markRegistrationAsBounced } from '../../services/emailService';
import { maskEmail, maskWhatsApp } from '../../utils/piiMask';
import { ReauthModal } from './ReauthModal';

interface AdminRegistrantsTabProps {
  registrations: AdminRegistration[];
  emailLogs: EmailLogRecord[];
  resends: ConfirmationResendRecord[];
  loading: boolean;
  currentRole: AdminRole;
  onUpdateLocalRegistration: (updated: AdminRegistration) => void;
  onRemoveLocalRegistration: (registrationId: string) => void;
  onAddLocalResend: (resend: ConfirmationResendRecord) => void;
  onAuditLogAdded: (entry: AuditLogRecord) => void;
}

const PAGE_SIZE = 15;

export function AdminRegistrantsTab({
  registrations,
  emailLogs,
  resends,
  loading,
  currentRole,
  onUpdateLocalRegistration,
  onRemoveLocalRegistration,
  onAddLocalResend,
  onAuditLogAdded,
}: AdminRegistrantsTabProps) {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [industryFilter, setIndustryFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [attendanceFilter, setAttendanceFilter] = useState('all');
  const [emailStatusFilter, setEmailStatusFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [drawerEditing, setDrawerEditing] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [reauthPrompt, setReauthPrompt] = useState<
    | null
    | { type: 'export' }
    | { type: 'delete'; registrationId: string; ticketNumber: string }
  >(null);

  // Edit form fields inside drawer
  const [editName, setEditName] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editStage, setEditStage] = useState<StageOption['id']>('aspiring');
  const [editIndustry, setEditIndustry] = useState('');
  const [editChallenge, setEditChallenge] = useState('');

  const canEdit = currentRole === 'owner' || currentRole === 'admin';
  const canManageBounces =
    currentRole === 'owner' || currentRole === 'admin' || currentRole === 'editor';
  const canToggleAttendance =
    currentRole === 'owner' || currentRole === 'admin' || currentRole === 'checkin';
  const canExport = currentRole === 'owner' || currentRole === 'admin';
  const canDelete = currentRole === 'owner';
  const canRevealPii = currentRole === 'owner' || currentRole === 'admin';

  const uniqueIndustries = useMemo(
    () => Array.from(new Set(registrations.map((r) => r.industry).filter(Boolean))).sort(),
    [registrations]
  );

  const uniqueChannels = useMemo(
    () => Array.from(new Set(registrations.map((r) => r.channel).filter(Boolean))).sort(),
    [registrations]
  );

  const filteredRegistrations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registrations.filter((reg) => {
      if (q) {
        const matchesQuery =
          reg.name.toLowerCase().includes(q) ||
          reg.email.toLowerCase().includes(q) ||
          reg.ticketNumber.toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }

      if (stageFilter !== 'all' && reg.stage !== stageFilter) return false;
      if (industryFilter !== 'all' && reg.industry !== industryFilter) return false;
      if (channelFilter !== 'all' && reg.channel !== channelFilter) return false;
      if (emailStatusFilter === 'unsubscribed') {
        if (!reg.unsubscribed) return false;
      } else if (emailStatusFilter !== 'all' && reg.emailStatus !== emailStatusFilter) {
        return false;
      }

      if (attendanceFilter === 'attended_any') {
        if (!reg.attendance.day1 && !reg.attendance.day2 && !reg.attendance.day3) return false;
      } else if (attendanceFilter === 'day1' && !reg.attendance.day1) {
        return false;
      } else if (attendanceFilter === 'day2' && !reg.attendance.day2) {
        return false;
      } else if (attendanceFilter === 'day3' && !reg.attendance.day3) {
        return false;
      } else if (attendanceFilter === 'not_attended') {
        if (reg.attendance.day1 || reg.attendance.day2 || reg.attendance.day3) return false;
      }

      return true;
    });
  }, [
    registrations,
    search,
    stageFilter,
    industryFilter,
    channelFilter,
    attendanceFilter,
    emailStatusFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRegistrations.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredRegistrations.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const selectedRegistrant = useMemo(
    () => registrations.find((r) => r.id === selectedId) ?? null,
    [registrations, selectedId]
  );

  const selectedEmailHistory = useMemo(() => {
    if (!selectedRegistrant) return [];
    const targetEmail = selectedRegistrant.email.toLowerCase();
    const logs = emailLogs
      .filter((l) => l.email.toLowerCase() === targetEmail)
      .map((l) => ({
        id: l.id,
        label: `${l.type} (${l.subject || 'Confirmation'})`,
        status: l.status,
        at: l.sentAt,
      }));
    const resendItems = resends
      .filter((rs) => rs.email.toLowerCase() === targetEmail)
      .map((rs) => ({
        id: rs.id,
        label: rs.type === 'ticket' ? 'Ticket resend queued' : 'Confirmation resend queued',
        status: rs.status,
        at: rs.requestedAt,
      }));
    return [...logs, ...resendItems].sort(
      (a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0)
    );
  }, [selectedRegistrant, emailLogs, resends]);

  const openDrawer = (reg: AdminRegistration) => {
    setSelectedId(reg.id);
    setDrawerEditing(false);
    setActionNotice(null);
    setActionError(null);
    setEditName(reg.name);
    setEditWhatsapp(reg.whatsapp);
    setEditStage(reg.stage);
    setEditIndustry(reg.industry);
    setEditChallenge(reg.challenge);
  };

  const handleToggleRevealPii = async (reg: AdminRegistration) => {
    if (!canRevealPii) return;
    const currentlyRevealed = Boolean(revealedIds[reg.id]);
    setRevealedIds((prev) => ({ ...prev, [reg.id]: !currentlyRevealed }));
    if (!currentlyRevealed) {
      const audit = await recordAuditLogEntry({
        action: 'reveal_pii',
        target: `${reg.ticketNumber} (${maskEmail(reg.email)})`,
      });
      if (audit) onAuditLogAdded(audit);
    }
  };

  const executeServerCsvExport = async () => {
    // Include only columns relevant to the active filters (minimal PII principle)
    const headers: string[] = ['Ticket Number', 'Full Name', 'Email', 'Stage', 'Industry'];
    const includeChannel = channelFilter === 'all';
    const includeAttendance = attendanceFilter !== 'not_attended';
    const includeEmailStatus = emailStatusFilter !== 'all' || emailLogs.length > 0;

    if (includeChannel) headers.push('Channel');
    if (includeAttendance) headers.push('Attendance (D1/D2/D3)');
    if (includeEmailStatus) headers.push('Email Status');
    headers.push('Registered At');

    const rows = filteredRegistrations.map((r) => {
      const row: string[] = [r.ticketNumber, r.name, r.email, r.stage, r.industry];
      if (includeChannel) row.push(r.channel);
      if (includeAttendance) {
        row.push(
          [
            r.attendance.day1 ? 'D1' : '-',
            r.attendance.day2 ? 'D2' : '-',
            r.attendance.day3 ? 'D3' : '-',
          ].join(' ')
        );
      }
      if (includeEmailStatus) row.push(r.emailStatus);
      row.push(r.createdAt ? r.createdAt.toISOString() : '');
      return row;
    });

    const filterSummary = [
      stageFilter !== 'all' ? `stage=${stageFilter}` : '',
      channelFilter !== 'all' ? `channel=${channelFilter}` : '',
      attendanceFilter !== 'all' ? `att=${attendanceFilter}` : '',
      emailStatusFilter !== 'all' ? `email=${emailStatusFilter}` : '',
    ]
      .filter(Boolean)
      .join(', ') || 'all';

    const { blob, audit } = await exportRegistrationsViaServer({
      headers,
      rows,
      filterSummary,
    });
    if (audit) onAuditLogAdded(audit);

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `build-to-compete-registrants-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleToggleDay = async (dayKey: 'day1' | 'day2' | 'day3') => {
    if (!selectedRegistrant || actionBusy || !canToggleAttendance) return;
    const nextVal = !selectedRegistrant.attendance[dayKey];
    setActionBusy(`att_${dayKey}`);
    setActionError(null);
    try {
      await toggleRegistrantAttendance(selectedRegistrant.id, dayKey, nextVal);
      onUpdateLocalRegistration({
        ...selectedRegistrant,
        attendance: { ...selectedRegistrant.attendance, [dayKey]: nextVal },
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update attendance.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleQueueEmail = async (type: 'confirmation' | 'ticket') => {
    if (!selectedRegistrant || actionBusy || !canEdit) return;
    setActionBusy(`resend_${type}`);
    setActionError(null);
    setActionNotice(null);
    try {
      const { resend, audit } = await queueAdminResendAction({
        email: selectedRegistrant.email,
        type,
        ticketNumber: selectedRegistrant.ticketNumber,
        registrationId: selectedRegistrant.id,
      });
      onAddLocalResend(resend);
      if (audit) onAuditLogAdded(audit);
      setActionNotice(
        type === 'ticket'
          ? 'Ticket pass resend queued for delivery.'
          : 'Confirmation email resend queued.'
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not queue email action.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRegistrant || actionBusy || !canEdit) return;
    setActionBusy('save_edit');
    setActionError(null);
    setActionNotice(null);
    try {
      const saved = await updateRegistrantDetails(selectedRegistrant.id, {
        name: editName,
        whatsapp: editWhatsapp,
        stage: editStage,
        industry: editIndustry,
        challenge: editChallenge,
      });
      onUpdateLocalRegistration({
        ...selectedRegistrant,
        ...saved,
      });
      setDrawerEditing(false);
      setActionNotice('Registrant profile updated.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save changes.');
    } finally {
      setActionBusy(null);
    }
  };

  const executeDelete = async (registrationId: string, ticketNumber: string) => {
    setActionBusy('delete');
    setActionError(null);
    try {
      const audit = await deleteRegistrantAndTicket(registrationId, ticketNumber);
      if (audit) onAuditLogAdded(audit);
      onRemoveLocalRegistration(registrationId);
      setSelectedId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete registrant.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleMarkBounced = async () => {
    if (!selectedRegistrant || actionBusy || !canManageBounces) return;
    setActionBusy('bounce');
    setActionError(null);
    setActionNotice(null);
    try {
      await markRegistrationAsBounced({
        registrationId: selectedRegistrant.id,
        email: selectedRegistrant.email,
        ticketNumber: selectedRegistrant.ticketNumber,
      });
      onUpdateLocalRegistration({
        ...selectedRegistrant,
        emailStatus: 'bounced',
      });
      setActionNotice('Registrant marked as bounced and suppressed from future sends.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not mark bounced.');
    } finally {
      setActionBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl border border-white/10 bg-[#12121B]" />
        <div className="h-80 animate-pulse rounded-2xl border border-white/10 bg-[#12121B]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Search + Filters + Re-auth Gated CSV Export */}
      <section className="rounded-2xl border border-white/12 bg-[#12121B] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, email, or ticket (BTC-2026-...)"
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] pl-10 pr-4 text-sm text-white outline-none placeholder:text-white/40 focus:border-[#8B5CF6]"
            />
          </div>

          {canExport && (
            <button
              type="button"
              onClick={() => setReauthPrompt({ type: 'export' })}
              disabled={filteredRegistrations.length === 0}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#8B5CF6]/45 bg-[#5B21B6]/30 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#5B21B6]/55 disabled:opacity-45"
            >
              <Download className="h-4 w-4 text-[#DDD6FE]" aria-hidden="true" />
              <span>Export CSV ({filteredRegistrations.length})</span>
            </button>
          )}
        </div>

        {!canEdit && (
          <p className="mt-3 rounded-xl border border-white/10 bg-[#0A0A0F] px-3.5 py-2 text-xs text-white/65">
            Read-only access — contact details remain masked for your role.
          </p>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          <select
            aria-label="Filter by stage"
            value={stageFilter}
            onChange={(e) => {
              setStageFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[42px] rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
          >
            <option value="all">All stages</option>
            <option value="aspiring">Aspiring</option>
            <option value="existing">Existing</option>
            <option value="other">Other</option>
          </select>

          <select
            aria-label="Filter by industry"
            value={industryFilter}
            onChange={(e) => {
              setIndustryFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[42px] rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
          >
            <option value="all">All industries</option>
            {uniqueIndustries.map((ind) => (
              <option key={ind} value={ind}>
                {ind}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by channel"
            value={channelFilter}
            onChange={(e) => {
              setChannelFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[42px] rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
          >
            <option value="all">All channels</option>
            {uniqueChannels.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by attendance"
            value={attendanceFilter}
            onChange={(e) => {
              setAttendanceFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[42px] rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
          >
            <option value="all">Any attendance</option>
            <option value="attended_any">Attended any day</option>
            <option value="day1">Day 1 attended</option>
            <option value="day2">Day 2 attended</option>
            <option value="day3">Day 3 attended</option>
            <option value="not_attended">Not checked in</option>
          </select>

          <select
            aria-label="Filter by email status"
            value={emailStatusFilter}
            onChange={(e) => {
              setEmailStatusFilter(e.target.value);
              setPage(1);
            }}
            className="col-span-2 min-h-[42px] rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white outline-none focus:border-[#8B5CF6] sm:col-span-1"
          >
            <option value="all">All email statuses</option>
            <option value="pending">Pending</option>
            <option value="sent">Sent</option>
            <option value="opened">Opened</option>
            <option value="bounced">Bounced</option>
            <option value="unsubscribed">Unsubscribed</option>
          </select>
        </div>
      </section>

      {/* List / Table (emails masked by default) */}
      <section className="rounded-2xl border border-white/12 bg-[#12121B]">
        {pageItems.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-semibold text-white">No registrants match those filters</p>
            <p className="mt-1 text-xs text-white/55">
              Try clearing your search or switching channel filters.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-white/10 md:hidden">
              {pageItems.map((reg) => {
                const daysAttended = [
                  reg.attendance.day1,
                  reg.attendance.day2,
                  reg.attendance.day3,
                ].filter(Boolean).length;
                const isRevealed = canRevealPii && Boolean(revealedIds[reg.id]);
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => openDrawer(reg)}
                    className="flex w-full items-start justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{reg.name}</p>
                      <p className="mt-0.5 truncate font-mono text-xs text-white/60">
                        {isRevealed ? reg.email : maskEmail(reg.email)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-white/55">
                        <span className="font-mono text-[#DDD6FE]">{reg.ticketNumber}</span>
                        <span>·</span>
                        <span>{reg.channel}</span>
                        <span>·</span>
                        <span className="capitalize">{reg.stage}</span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right text-[11px]">
                      <p
                        className={`font-mono ${
                          reg.unsubscribed
                            ? 'text-amber-300'
                            : reg.emailStatus === 'bounced'
                            ? 'text-red-300'
                            : 'text-white/75'
                        }`}
                      >
                        {reg.unsubscribed ? 'unsubscribed' : reg.emailStatus}
                      </p>
                      {daysAttended > 0 && (
                        <p className="mt-1 font-mono text-[#A78BFA]">{daysAttended}/3 days</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs font-medium text-white/50">
                    <th className="px-5 py-3">Attendee</th>
                    <th className="px-4 py-3">Ticket</th>
                    <th className="px-4 py-3">Stage · Industry</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3">Attendance</th>
                    <th className="px-5 py-3 text-right">Email</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {pageItems.map((reg) => {
                    const isRevealed = canRevealPii && Boolean(revealedIds[reg.id]);
                    return (
                      <tr
                        key={reg.id}
                        onClick={() => openDrawer(reg)}
                        className="cursor-pointer transition-colors hover:bg-white/[0.03]"
                      >
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-white">{reg.name}</p>
                          <p className="font-mono text-xs text-white/55">
                            {isRevealed ? reg.email : maskEmail(reg.email)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-[#DDD6FE] tabular-nums">
                          {reg.ticketNumber}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-xs font-medium capitalize text-white/85">
                            {reg.stage}
                          </p>
                          <p className="text-xs text-white/55">{reg.industry}</p>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-white/75">
                          {reg.channel}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-white/75 tabular-nums">
                          {[
                            reg.attendance.day1 ? 'D1' : '·',
                            reg.attendance.day2 ? 'D2' : '·',
                            reg.attendance.day3 ? 'D3' : '·',
                          ].join(' ')}
                        </td>
                        <td
                          className={`px-5 py-3.5 text-right font-mono text-xs capitalize ${
                            reg.unsubscribed
                              ? 'text-amber-300'
                              : reg.emailStatus === 'bounced'
                              ? 'text-red-300'
                              : 'text-white/75'
                          }`}
                        >
                          {reg.unsubscribed ? 'Unsubscribed' : reg.emailStatus}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 sm:px-5">
              <p className="font-mono text-xs text-white/55 tabular-nums">
                Page {safePage} of {totalPages} · {filteredRegistrations.length} results
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white disabled:opacity-35"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Slide-over / Bottom-sheet Detail Drawer */}
      <AnimatePresence>
        {selectedRegistrant && (
          <div className="fixed inset-0 z-50 flex items-end justify-end md:items-stretch">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedId(null)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />

            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-[88vh] w-full flex-col overflow-hidden rounded-t-[28px] border-t border-white/15 bg-[#0D0D15] text-white shadow-2xl md:h-full md:max-w-lg md:rounded-none md:border-l md:border-t-0"
            >
              {/* Drawer Header */}
              <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-[#A78BFA] tabular-nums">
                    {selectedRegistrant.ticketNumber}
                  </p>
                  <h3 className="mt-0.5 truncate font-display text-xl font-bold text-white">
                    {selectedRegistrant.name}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="truncate font-mono text-xs text-white/70">
                      {canRevealPii && revealedIds[selectedRegistrant.id]
                        ? selectedRegistrant.email
                        : maskEmail(selectedRegistrant.email)}
                    </span>
                    {canRevealPii && (
                      <button
                        type="button"
                        onClick={() => void handleToggleRevealPii(selectedRegistrant)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-[#DDD6FE] hover:bg-white/10"
                      >
                        {revealedIds[selectedRegistrant.id] ? (
                          <>
                            <EyeOff className="h-3 w-3" aria-hidden="true" />
                            <span>Mask</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            <span>Reveal</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  aria-label="Close registrant drawer"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/80 hover:bg-white/10"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Drawer Scroll Body */}
              <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
                {actionNotice && (
                  <div className="rounded-xl border border-[#8B5CF6]/45 bg-[#5B21B6]/25 px-3.5 py-2.5 text-xs text-[#DDD6FE]">
                    {actionNotice}
                  </div>
                )}

                {actionError && (
                  <div className="rounded-xl border border-red-400/35 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-200">
                    {actionError}
                  </div>
                )}

                {/* Attendance Toggles */}
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-white/50">
                    Daily Check-in
                  </p>
                  <div className="mt-2.5 grid grid-cols-3 gap-2.5">
                    {(['day1', 'day2', 'day3'] as const).map((dayKey, idx) => {
                      const active = selectedRegistrant.attendance[dayKey];
                      return (
                        <button
                          key={dayKey}
                          type="button"
                          disabled={!canToggleAttendance || actionBusy === `att_${dayKey}`}
                          onClick={() => handleToggleDay(dayKey)}
                          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:cursor-default disabled:opacity-65 ${
                            active
                              ? 'border-[#8B5CF6] bg-[#5B21B6] text-white'
                              : 'border-white/15 bg-white/[0.04] text-white/70 hover:border-white/30'
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                          <span>Day {idx + 1}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Email & Pass Actions */}
                {canEdit && (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={Boolean(actionBusy)}
                      onClick={() => handleQueueEmail('confirmation')}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50"
                    >
                      {actionBusy === 'resend_confirmation' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                      )}
                      <span>Resend confirmation</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(actionBusy)}
                      onClick={() => handleQueueEmail('ticket')}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50"
                    >
                      {actionBusy === 'resend_ticket' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Ticket className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                      )}
                      <span>Resend ticket</span>
                    </button>
                  </div>
                )}

                {/* Edit Mode or Read Answers */}
                {drawerEditing ? (
                  <form
                    onSubmit={handleSaveEdit}
                    className="space-y-3 rounded-2xl border border-white/12 bg-[#12121B] p-4"
                  >
                    <p className="text-xs font-semibold text-[#A78BFA]">Edit registrant details</p>
                    <label className="block">
                      <span className="text-xs text-white/60">Full name</span>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        required
                        className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-sm text-white outline-none focus:border-[#8B5CF6]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs text-white/60">WhatsApp (E.164)</span>
                      <input
                        type="text"
                        value={editWhatsapp}
                        onChange={(e) => setEditWhatsapp(e.target.value)}
                        required
                        className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 font-mono text-sm text-white outline-none focus:border-[#8B5CF6]"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="text-xs text-white/60">Stage</span>
                        <select
                          value={editStage}
                          onChange={(e) => setEditStage(e.target.value as StageOption['id'])}
                          className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
                        >
                          <option value="aspiring">Aspiring</option>
                          <option value="existing">Existing</option>
                          <option value="other">Other</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-xs text-white/60">Industry</span>
                        <input
                          type="text"
                          value={editIndustry}
                          onChange={(e) => setEditIndustry(e.target.value)}
                          required
                          className="mt-1 min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
                        />
                      </label>
                    </div>
                    <label className="block">
                      <span className="text-xs text-white/60">Challenge</span>
                      <textarea
                        rows={3}
                        value={editChallenge}
                        onChange={(e) => setEditChallenge(e.target.value)}
                        required
                        className="mt-1 w-full rounded-xl border border-white/15 bg-[#0A0A0F] p-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
                      />
                    </label>

                    <div className="flex gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={actionBusy === 'save_edit'}
                        className="min-h-[42px] flex-1 rounded-xl bg-[#7C3AED] px-4 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                      >
                        {actionBusy === 'save_edit' ? 'Saving...' : 'Save changes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDrawerEditing(false)}
                        className="min-h-[42px] rounded-xl border border-white/15 px-4 text-xs font-semibold text-white/75"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-4 rounded-2xl border border-white/12 bg-[#12121B] p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold uppercase tracking-wider text-white/50">
                        Registration Answers
                      </span>
                      <a
                        href={`/ticket/${selectedRegistrant.ticketNumber}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#A78BFA] hover:text-[#DDD6FE]"
                      >
                        <span>View Pass</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>

                    <dl className="space-y-2.5">
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-white/50">WhatsApp</dt>
                        <dd className="flex items-center gap-2 font-mono text-white">
                          <span>
                            {canRevealPii && revealedIds[selectedRegistrant.id]
                              ? selectedRegistrant.whatsapp
                              : maskWhatsApp(selectedRegistrant.whatsapp)}
                          </span>
                          {canRevealPii && !revealedIds[selectedRegistrant.id] && (
                            <button
                              type="button"
                              onClick={() => void handleToggleRevealPii(selectedRegistrant)}
                              className="text-[11px] font-medium text-[#A78BFA] hover:underline"
                            >
                              Reveal
                            </button>
                          )}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-white/50">Stage</dt>
                        <dd className="capitalize text-white">{selectedRegistrant.stage}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-white/50">Industry</dt>
                        <dd className="text-right text-white">{selectedRegistrant.industry}</dd>
                      </div>
                      <div>
                        <dt className="text-white/50">Challenge</dt>
                        <dd className="mt-1 leading-relaxed text-white/85">
                          “{selectedRegistrant.challenge}”
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4 border-t border-white/10 pt-2.5">
                        <dt className="text-white/50">Tracked channel</dt>
                        <dd className="font-mono text-[#DDD6FE]">{selectedRegistrant.channel}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-white/50">Self-reported</dt>
                        <dd className="text-right text-white/85">
                          {selectedRegistrant.selfReportedSource}
                          {selectedRegistrant.selfReportedOther
                            ? ` (${selectedRegistrant.selfReportedOther})`
                            : ''}
                        </dd>
                      </div>
                      {selectedRegistrant.referredBy && (
                        <div className="flex justify-between gap-4">
                          <dt className="text-white/50">Referred by</dt>
                          <dd className="font-mono text-[#A78BFA]">
                            {selectedRegistrant.referredBy}
                          </dd>
                        </div>
                      )}
                      {selectedRegistrant.createdAt && (
                        <div className="flex justify-between gap-4">
                          <dt className="text-white/50">Registered</dt>
                          <dd className="font-mono text-white/70">
                            {selectedRegistrant.createdAt.toLocaleString()}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                )}

                {/* Email History */}
                <div className="rounded-2xl border border-white/12 bg-[#12121B] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-white/50">
                      Email History
                    </p>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono text-xs capitalize ${
                          selectedRegistrant.unsubscribed
                            ? 'text-amber-300'
                            : selectedRegistrant.emailStatus === 'bounced'
                            ? 'text-red-300'
                            : 'text-[#A78BFA]'
                        }`}
                      >
                        Status:{' '}
                        {selectedRegistrant.unsubscribed
                          ? 'Unsubscribed'
                          : selectedRegistrant.emailStatus}
                      </span>
                      {canManageBounces && selectedRegistrant.emailStatus !== 'bounced' && (
                        <button
                          type="button"
                          disabled={Boolean(actionBusy)}
                          onClick={() => void handleMarkBounced()}
                          className="rounded-lg border border-red-400/25 bg-red-950/25 px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-950/45 disabled:opacity-50"
                        >
                          {actionBusy === 'bounce' ? 'Saving...' : 'Mark as bounced'}
                        </button>
                      )}
                    </div>
                  </div>

                  {selectedEmailHistory.length === 0 ? (
                    <div className="mt-3 flex items-center gap-2 text-xs text-white/50">
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>No email events logged yet.</span>
                    </div>
                  ) : (
                    <ul className="mt-3 divide-y divide-white/8 text-xs">
                      {selectedEmailHistory.map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                          <span className="truncate text-white/80">{item.label}</span>
                          <span className="shrink-0 font-mono text-[11px] capitalize text-[#DDD6FE]">
                            {item.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Drawer Footer Actions */}
              {(canEdit || canDelete) && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-3.5 sm:px-6">
                  {canEdit && !drawerEditing && (
                    <button
                      type="button"
                      onClick={() => setDrawerEditing(true)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      <Pencil className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  )}

                  {canDelete && (
                    <button
                      type="button"
                      disabled={actionBusy === 'delete'}
                      onClick={() =>
                        setReauthPrompt({
                          type: 'delete',
                          registrationId: selectedRegistrant.id,
                          ticketNumber: selectedRegistrant.ticketNumber,
                        })
                      }
                      className="ml-auto inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-400/25 bg-red-950/25 px-3.5 text-xs font-semibold text-red-200 hover:bg-red-950/45 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{actionBusy === 'delete' ? 'Deleting...' : 'Delete'}</span>
                    </button>
                  )}
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Re-authentication Gate for CSV Export & Registrant Deletion */}
      <ReauthModal
        open={Boolean(reauthPrompt)}
        actionTitle={
          reauthPrompt?.type === 'export'
            ? `Export ${filteredRegistrations.length} registrants to CSV`
            : 'Delete registrant permanently'
        }
        actionDescription={
          reauthPrompt?.type === 'export'
            ? 'Your export will be verified on the server, include only the filtered dataset, and be recorded in the security audit log.'
            : `This will permanently delete ticket ${
                reauthPrompt?.type === 'delete' ? reauthPrompt.ticketNumber : ''
              } and its attendee record. This event is recorded in the audit log.`
        }
        onClose={() => setReauthPrompt(null)}
        onVerified={async () => {
          if (!reauthPrompt) return;
          if (reauthPrompt.type === 'export') {
            await executeServerCsvExport();
          } else {
            await executeDelete(reauthPrompt.registrationId, reauthPrompt.ticketNumber);
          }
        }}
      />
    </div>
  );
}
