import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Calendar,
  Check,
  History,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { PartnerItem } from '../../config/eventConfig';
import type { PublicEventSettings } from '../../contexts/EventSettingsContext';
import { isAppCheckConfigured } from '../../lib/firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  getActiveOwnersCount,
  inviteTeammate,
  removeRevokedTeammate,
  revokeTeammate,
  saveOperationsEventSettings,
  savePublicEventSettings,
  signOutEverywhere,
  TEAM_ROLE_META,
  updateTeammateExpiry,
  updateTeammateRole,
  type AdminRole,
  type AdminUserRecord,
  type AuditLogAction,
  type AuditLogRecord,
  type OperationsSettings,
} from '../../services/adminService';
import { fetchEmailEngineStatus, type EmailEngineStatus } from '../../services/emailService';
import { ReauthModal } from './ReauthModal';

interface AdminSettingsTabProps {
  publicSettings: PublicEventSettings;
  operationsSettings: OperationsSettings;
  admins: AdminUserRecord[];
  auditLogs: AuditLogRecord[];
  currentUserEmail: string;
  currentRole: AdminRole;
  onPublicSettingsSaved: (saved: PublicEventSettings) => void;
  onOperationsSettingsSaved: (saved: OperationsSettings) => void;
  onTeammateUpserted: (member: AdminUserRecord) => void;
  onTeammateUpdated: (email: string, patch: Partial<AdminUserRecord>) => void;
  onTeammateDeleted: (email: string) => void;
  onAuditLogAdded: (entry: AuditLogRecord) => void;
}

type SettingsSubTab = 'event' | 'team' | 'sending' | 'security';

const AUDIT_ACTION_LABELS: Record<AuditLogAction, string> = {
  login: 'Login',
  denied_login: 'Denied login',
  export: 'CSV export',
  resend: 'Email resend',
  delete: 'Delete registrant',
  template_edit: 'Template edit',
  settings_change: 'Settings change',
  campaign_send: 'Campaign send',
  reveal_pii: 'Reveal PII',
  admin_change: 'Admin change',
  team_invite: 'Team invite',
  team_role_change: 'Role change',
  team_expiry_change: 'Expiry change',
  team_revoke: 'Access revoked',
  signout_everywhere: 'Sign out everywhere',
};

const ROLE_ORDER: AdminRole[] = ['owner', 'admin', 'editor', 'checkin', 'viewer'];

function toDateInputValue(date: Date | null): string {
  if (!date) return '';
  return date.toISOString().slice(0, 10);
}

function getEffectiveStatus(member: AdminUserRecord): {
  key: 'invited' | 'active' | 'expired' | 'revoked';
  label: string;
  toneClass: string;
} {
  if (member.status === 'revoked') {
    return {
      key: 'revoked',
      label: 'Revoked',
      toneClass: 'border-red-400/30 bg-red-950/35 text-red-200',
    };
  }
  if (member.expiresAt && member.expiresAt.getTime() <= Date.now()) {
    return {
      key: 'expired',
      label: 'Expired',
      toneClass: 'border-amber-400/35 bg-amber-950/30 text-amber-200',
    };
  }
  if (member.status === 'invited') {
    return {
      key: 'invited',
      label: 'Invited',
      toneClass: 'border-[#8B5CF6]/45 bg-[#5B21B6]/25 text-[#DDD6FE]',
    };
  }
  return {
    key: 'active',
    label: 'Active',
    toneClass: 'border-emerald-400/30 bg-emerald-950/30 text-emerald-200',
  };
}

export function AdminSettingsTab({
  publicSettings,
  operationsSettings,
  admins,
  auditLogs,
  currentUserEmail,
  currentRole,
  onPublicSettingsSaved,
  onOperationsSettingsSaved,
  onTeammateUpserted,
  onTeammateUpdated,
  onTeammateDeleted,
  onAuditLogAdded,
}: AdminSettingsTabProps) {
  const isOwner = currentRole === 'owner';
  const canManageSettings = currentRole === 'owner' || currentRole === 'admin';

  const [subTab, setSubTab] = useState<SettingsSubTab>('event');

  // Public schedule & registration settings
  const [whatsappUrl, setWhatsappUrl] = useState(publicSettings.whatsappCommunityUrl);
  const [dateLabel, setDateLabel] = useState(publicSettings.dateLabel);
  const [timeLabel, setTimeLabel] = useState(publicSettings.timeLabel);
  const [datesConfirmed, setDatesConfirmed] = useState(publicSettings.datesConfirmed);
  const [countdownIso, setCountdownIso] = useState(publicSettings.countdownTargetIso);
  const [registrationOpen, setRegistrationOpen] = useState(publicSettings.registrationOpen);
  const [partners, setPartners] = useState<PartnerItem[]>(publicSettings.partners);

  // Operations email settings (Owner-only)
  const [senderName, setSenderName] = useState(operationsSettings.senderName);
  const [replyToEmail, setReplyToEmail] = useState(operationsSettings.replyToEmail);
  const [dailyEmailCap, setDailyEmailCap] = useState(String(operationsSettings.dailyEmailCap));

  // Team invite & row expiry drafts (Owner-only)
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<AdminRole>('admin');
  const [inviteExpiry, setInviteExpiry] = useState('');
  const [expiryDrafts, setExpiryDrafts] = useState<Record<string, string>>({});

  // Audit log filters
  const [auditActionFilter, setAuditActionFilter] = useState<string>('all');
  const [auditSearch, setAuditSearch] = useState('');

  const [savingPublic, setSavingPublic] = useState(false);
  const [publicNotice, setPublicNotice] = useState<string | null>(null);
  const [publicError, setPublicError] = useState<string | null>(null);

  const [savingOps, setSavingOps] = useState(false);
  const [opsNotice, setOpsNotice] = useState<string | null>(null);
  const [opsError, setOpsError] = useState<string | null>(null);

  const [teamBusy, setTeamBusy] = useState(false);
  const [teamError, setTeamError] = useState<string | null>(null);
  const [teamNotice, setTeamNotice] = useState<string | null>(null);
  const [emailStatus, setEmailStatus] = useState<EmailEngineStatus | null>(null);

  // Re-authentication modal state for sensitive Settings changes
  const [reauthAction, setReauthAction] = useState<
    | null
    | { type: 'save_sending' }
    | { type: 'invite_teammate'; email: string; role: AdminRole; expiry: string }
    | { type: 'change_role'; email: string; role: AdminRole }
    | { type: 'change_expiry'; email: string; expiresDateStr: string | null }
    | { type: 'revoke_teammate'; email: string }
    | { type: 'delete_teammate'; email: string }
    | { type: 'signout_everywhere' }
  >(null);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const activeOwnersCount = useMemo(() => getActiveOwnersCount(admins), [admins]);
  const activeTeamCount = useMemo(
    () =>
      admins.filter(
        (a) =>
          a.status !== 'revoked' && (!a.expiresAt || a.expiresAt.getTime() > Date.now())
      ).length,
    [admins]
  );

  // Protect restricted sub-tabs if role changes live
  useEffect(() => {
    if (!isOwner && subTab === 'team') {
      setSubTab('event');
    } else if (!canManageSettings && subTab === 'sending') {
      setSubTab('event');
    }
  }, [isOwner, canManageSettings, subTab]);

  useEffect(() => {
    if (!canManageSettings) return;
    let active = true;
    void fetchEmailEngineStatus().then((res) => {
      if (active) setEmailStatus(res);
    });
    return () => {
      active = false;
    };
  }, [canManageSettings]);

  useEffect(() => {
    setWhatsappUrl(publicSettings.whatsappCommunityUrl);
    setDateLabel(publicSettings.dateLabel);
    setTimeLabel(publicSettings.timeLabel);
    setDatesConfirmed(publicSettings.datesConfirmed);
    setCountdownIso(publicSettings.countdownTargetIso);
    setRegistrationOpen(publicSettings.registrationOpen);
    setPartners(publicSettings.partners);
  }, [publicSettings]);

  useEffect(() => {
    setSenderName(operationsSettings.senderName);
    setReplyToEmail(operationsSettings.replyToEmail);
    setDailyEmailCap(String(operationsSettings.dailyEmailCap));
  }, [operationsSettings]);

  useEffect(() => {
    const nextDrafts: Record<string, string> = {};
    for (const member of admins) {
      nextDrafts[member.email] = toDateInputValue(member.expiresAt);
    }
    setExpiryDrafts(nextDrafts);
  }, [admins]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (auditActionFilter !== 'all' && entry.action !== auditActionFilter) return false;
      if (q) {
        const hit =
          entry.adminEmail.toLowerCase().includes(q) ||
          entry.target.toLowerCase().includes(q) ||
          entry.ip.toLowerCase().includes(q) ||
          entry.device.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [auditLogs, auditActionFilter, auditSearch]);

  const availableSubTabs: Array<{ id: SettingsSubTab; label: string }> = isOwner
    ? [
        { id: 'event', label: 'Event & Partners' },
        { id: 'team', label: 'Team' },
        { id: 'sending', label: 'Sending Account' },
        { id: 'security', label: 'Security & Audit Log' },
      ]
    : canManageSettings
    ? [
        { id: 'event', label: 'Event & Partners' },
        { id: 'sending', label: 'Sending Account' },
        { id: 'security', label: 'Security & Audit Log' },
      ]
    : [
        { id: 'event', label: 'Event & Partners' },
        { id: 'security', label: 'Security & Audit Log' },
      ];

  const handleSavePublic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSettings) return;
    setSavingPublic(true);
    setPublicNotice(null);
    setPublicError(null);

    try {
      const { settings, audit } = await savePublicEventSettings({
        whatsappCommunityUrl: whatsappUrl,
        dateLabel,
        timeLabel,
        datesConfirmed,
        countdownTargetIso: countdownIso,
        partners,
        registrationOpen,
      });
      onPublicSettingsSaved(settings);
      if (audit) onAuditLogAdded(audit);
      setPublicNotice('Live public site settings saved to Firestore.');
    } catch (err) {
      setPublicError(err instanceof Error ? err.message : 'Failed to save public settings.');
    } finally {
      setSavingPublic(false);
    }
  };

  const executeSaveOperations = async () => {
    setSavingOps(true);
    setOpsNotice(null);
    setOpsError(null);
    try {
      const { settings, audit } = await saveOperationsEventSettings({
        senderName,
        replyToEmail,
        dailyEmailCap: Number(dailyEmailCap) || 0,
        sessionRevokedBeforeMs: operationsSettings.sessionRevokedBeforeMs ?? 0,
      });
      onOperationsSettingsSaved(settings);
      if (audit) onAuditLogAdded(audit);
      setOpsNotice('Sender & email cap settings saved.');
    } catch (err) {
      setOpsError(err instanceof Error ? err.message : 'Failed to save email settings.');
    } finally {
      setSavingOps(false);
    }
  };

  const executeInviteTeammate = async (email: string, role: AdminRole, expiry: string) => {
    setTeamBusy(true);
    setTeamError(null);
    setTeamNotice(null);
    try {
      const { member, audit } = await inviteTeammate({
        rawEmail: email,
        role,
        expiresDateStr: expiry || undefined,
        addedByEmail: currentUserEmail,
      });
      onTeammateUpserted(member);
      if (audit) onAuditLogAdded(audit);
      setInviteEmail('');
      setInviteExpiry('');
      setTeamNotice(
        `Invited ${member.email} as ${TEAM_ROLE_META[role].label}. They can sign in immediately with Google.`
      );
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Could not invite teammate.');
    } finally {
      setTeamBusy(false);
    }
  };

  const executeChangeRole = async (email: string, newRole: AdminRole) => {
    setTeamBusy(true);
    setTeamError(null);
    setTeamNotice(null);
    try {
      const res = await updateTeammateRole({
        targetEmail: email,
        newRole,
        currentAdmins: admins,
      });
      onTeammateUpdated(res.email, { role: res.role, updatedAt: new Date() });
      if (res.audit) onAuditLogAdded(res.audit);
      setTeamNotice(`Updated ${res.email} to ${TEAM_ROLE_META[res.role].label}.`);
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Could not update role.');
    } finally {
      setTeamBusy(false);
    }
  };

  const executeChangeExpiry = async (email: string, expiresDateStr: string | null) => {
    setTeamBusy(true);
    setTeamError(null);
    setTeamNotice(null);
    try {
      const res = await updateTeammateExpiry({
        targetEmail: email,
        expiresDateStr,
      });
      onTeammateUpdated(res.email, { expiresAt: res.expiresAt, updatedAt: new Date() });
      if (res.audit) onAuditLogAdded(res.audit);
      setTeamNotice(
        res.expiresAt
          ? `Set access expiry for ${res.email} to ${res.expiresAt.toLocaleDateString()}.`
          : `Cleared access expiry for ${res.email}.`
      );
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Could not update expiry date.');
    } finally {
      setTeamBusy(false);
    }
  };

  const executeRevokeTeammate = async (email: string) => {
    setTeamBusy(true);
    setTeamError(null);
    setTeamNotice(null);
    try {
      const res = await revokeTeammate({
        targetEmail: email,
        currentAdmins: admins,
      });
      onTeammateUpdated(res.email, {
        status: 'revoked',
        revokedAtMs: res.revokedAtMs,
        updatedAt: new Date(),
      });
      if (res.audit) onAuditLogAdded(res.audit);
      setTeamNotice(`Revoked ${res.email} and signed them out everywhere.`);
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Could not revoke teammate.');
    } finally {
      setTeamBusy(false);
    }
  };

  const executeDeleteTeammate = async (email: string) => {
    setTeamBusy(true);
    setTeamError(null);
    setTeamNotice(null);
    try {
      const audit = await removeRevokedTeammate(email, admins);
      onTeammateDeleted(email);
      if (audit) onAuditLogAdded(audit);
      setTeamNotice(`Removed ${email} from team list.`);
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Could not remove teammate.');
    } finally {
      setTeamBusy(false);
    }
  };

  const handleAddPartner = () => {
    setPartners((prev) => [...prev, { name: '' }]);
  };

  const handleMovePartner = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= partners.length) return;
    setPartners((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      {/* Sub-tab Switcher */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="flex flex-wrap gap-2 border-b border-white/10 pb-3"
      >
        {availableSubTabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={subTab === item.id}
            onClick={() => setSubTab(item.id)}
            className={`min-h-[40px] rounded-xl px-4 text-xs font-semibold transition-colors ${
              subTab === item.id
                ? 'bg-[#5B21B6] text-white'
                : 'border border-white/12 bg-[#12121B] text-white/65 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Sub-tab 1: Event & Partners */}
      {subTab === 'event' && (
        <form
          onSubmit={handleSavePublic}
          className="space-y-5 rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6"
        >
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Live event & landing page settings
            </h2>
            <p className="text-xs text-white/55">
              Changes update the live landing page immediately without redeploying
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-white/70">WhatsApp community link</span>
              <input
                type="url"
                value={whatsappUrl}
                onChange={(e) => setWhatsappUrl(e.target.value)}
                disabled={!canManageSettings}
                required
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3.5 text-sm text-white outline-none focus:border-[#8B5CF6] disabled:opacity-60"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-white/70">Event dates label</span>
              <input
                type="text"
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                disabled={!canManageSettings}
                required
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3.5 text-sm text-white outline-none focus:border-[#8B5CF6] disabled:opacity-60"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-white/70">Daily session time</span>
              <input
                type="text"
                value={timeLabel}
                onChange={(e) => setTimeLabel(e.target.value)}
                disabled={!canManageSettings}
                required
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3.5 text-sm text-white outline-none focus:border-[#8B5CF6] disabled:opacity-60"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-white/70">
                Countdown target (ISO 8601)
              </span>
              <input
                type="text"
                value={countdownIso}
                onChange={(e) => setCountdownIso(e.target.value)}
                disabled={!canManageSettings}
                required
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3.5 font-mono text-sm text-white outline-none focus:border-[#8B5CF6] disabled:opacity-60"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#0A0A0F] px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-white">Dates confirmed</p>
                <p className="text-xs text-white/50">Uncheck to show TO CONFIRM on Hero</p>
              </div>
              <input
                type="checkbox"
                checked={datesConfirmed}
                disabled={!canManageSettings}
                onChange={(e) => setDatesConfirmed(e.target.checked)}
                className="h-5 w-5 accent-[#8B5CF6]"
              />
            </label>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#0A0A0F] px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-white">Registration open</p>
                <p className="text-xs text-white/50">Pause public sign-ups anytime</p>
              </div>
              <input
                type="checkbox"
                checked={registrationOpen}
                disabled={!canManageSettings}
                onChange={(e) => setRegistrationOpen(e.target.checked)}
                className="h-5 w-5 accent-[#8B5CF6]"
              />
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-white">Partner belt names</p>
                <p className="text-xs text-white/50">
                  Display order for the marquee belt; leave URL empty for plain text
                </p>
              </div>
              {canManageSettings && (
                <button
                  type="button"
                  onClick={handleAddPartner}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10"
                >
                  <Plus className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                  <span>Add partner</span>
                </button>
              )}
            </div>

            <div className="mt-3 space-y-2.5">
              {partners.map((partner, idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#0A0A0F] p-3 sm:flex-row sm:items-center"
                >
                  <input
                    type="text"
                    value={partner.name}
                    disabled={!canManageSettings}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPartners((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, name: val } : p))
                      );
                    }}
                    placeholder="Partner name"
                    className="min-h-[40px] flex-1 rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
                  />
                  <input
                    type="url"
                    value={partner.url ?? ''}
                    disabled={!canManageSettings}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPartners((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, url: val } : p))
                      );
                    }}
                    placeholder="Optional URL (https://...)"
                    className="min-h-[40px] flex-1 rounded-lg border border-white/12 bg-[#12121B] px-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
                  />
                  {canManageSettings && (
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMovePartner(idx, -1)}
                        aria-label="Move partner up"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-white/70 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === partners.length - 1}
                        onClick={() => handleMovePartner(idx, 1)}
                        aria-label="Move partner down"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-white/70 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPartners((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove partner"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-400/20 text-red-300 hover:bg-red-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {publicNotice && (
            <p className="flex items-center gap-2 text-xs text-[#DDD6FE]">
              <Check className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
              <span>{publicNotice}</span>
            </p>
          )}
          {publicError && <p className="text-xs text-red-300">{publicError}</p>}

          {canManageSettings && (
            <button
              type="submit"
              disabled={savingPublic}
              className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-gradient-to-b from-[#9F7AEA] to-[#5B21B6] px-6 text-xs font-semibold text-white transition-transform hover:-translate-y-0.5 disabled:opacity-50"
            >
              {savingPublic ? 'Saving live settings...' : 'Save live event settings'}
            </button>
          )}
        </form>
      )}

      {/* Sub-tab 2: Team Access (Owner-only) */}
      {subTab === 'team' && isOwner && (
        <div className="space-y-6">
          <section className="space-y-5 rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">Team access</h2>
                <p className="text-xs text-white/55">
                  Invite teammates with their Google email. They sign in immediately with Google —
                  no password required.
                </p>
              </div>
              <Shield className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
            </div>

            {activeTeamCount < 2 && (
              <div className="rounded-xl border border-[#8B5CF6]/45 bg-[#5B21B6]/20 px-4 py-3 text-xs text-[#DDD6FE]">
                <strong>Recovery tip:</strong> Invite a backup teammate or secondary Owner email so
                you never risk losing organizer access.
              </div>
            )}

            {/* Invite Teammate Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!inviteEmail.trim()) return;
                setReauthAction({
                  type: 'invite_teammate',
                  email: inviteEmail.trim(),
                  role: inviteRole,
                  expiry: inviteExpiry,
                });
              }}
              className="space-y-3 rounded-2xl border border-white/10 bg-[#0A0A0F] p-4"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#DDD6FE]">
                <UserPlus className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
                <span>Invite teammate</span>
              </div>

              <div className="grid gap-3 md:grid-cols-12">
                <label className="block md:col-span-5">
                  <span className="text-[11px] font-medium text-white/60">Google email</span>
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="teammate@gmail.com"
                    required
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#12121B] px-3.5 text-sm text-white outline-none focus:border-[#8B5CF6]"
                  />
                </label>

                <label className="block md:col-span-3">
                  <span className="text-[11px] font-medium text-white/60">Role</span>
                  <select
                    aria-label="Teammate role"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as AdminRole)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#12121B] px-3 text-xs font-semibold text-white outline-none focus:border-[#8B5CF6]"
                  >
                    {ROLE_ORDER.map((roleKey) => (
                      <option key={roleKey} value={roleKey}>
                        {TEAM_ROLE_META[roleKey].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block md:col-span-2">
                  <span className="text-[11px] font-medium text-white/60">Expiry (optional)</span>
                  <input
                    type="date"
                    min={todayIso}
                    value={inviteExpiry}
                    onChange={(e) => setInviteExpiry(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#12121B] px-2.5 text-xs text-white outline-none focus:border-[#8B5CF6]"
                  />
                </label>

                <div className="flex items-end md:col-span-2">
                  <button
                    type="submit"
                    disabled={teamBusy}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-xs font-semibold text-[#0A0A0F] transition-colors hover:bg-[#F5F3FF] disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#5B21B6]" aria-hidden="true" />
                    <span>Invite</span>
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-white/55">
                <strong className="text-[#A78BFA]">{TEAM_ROLE_META[inviteRole].label}:</strong>{' '}
                {TEAM_ROLE_META[inviteRole].description}.
              </p>
            </form>

            {teamNotice && (
              <p className="flex items-center gap-2 text-xs text-[#DDD6FE]">
                <Check className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
                <span>{teamNotice}</span>
              </p>
            )}
            {teamError && <p className="text-xs text-red-300">{teamError}</p>}

            {/* Team Roster */}
            <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#0A0A0F]">
              {admins.map((member) => {
                const isPrimaryOwner =
                  member.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
                const isSelf =
                  member.email.toLowerCase() === currentUserEmail.trim().toLowerCase();
                const isLastOwner = member.role === 'owner' && activeOwnersCount <= 1;
                const statusInfo = getEffectiveStatus(member);
                const draftExpiry = expiryDrafts[member.email] ?? '';
                const currentExpiry = toDateInputValue(member.expiresAt);
                const expiryDirty = draftExpiry !== currentExpiry;

                return (
                  <div
                    key={member.email}
                    className="flex flex-col gap-3.5 px-4 py-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-mono text-xs font-semibold text-white">
                          {member.email}
                        </p>
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusInfo.toneClass}`}
                        >
                          {statusInfo.label}
                        </span>
                        {isPrimaryOwner && (
                          <span className="text-[11px] font-medium text-[#A78BFA]">
                            Primary owner
                          </span>
                        )}
                        {isSelf && !isPrimaryOwner && (
                          <span className="text-[11px] text-white/50">(You)</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/55">
                        <span>
                          Role:{' '}
                          <strong className="text-white/85">
                            {TEAM_ROLE_META[member.role].label}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Last sign-in:{' '}
                          {member.lastSignInAt
                            ? member.lastSignInAt.toLocaleString([], {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })
                            : member.status === 'invited'
                            ? 'Pending first Google sign-in'
                            : 'Not recorded'}
                        </span>
                        {member.expiresAt && (
                          <>
                            <span>·</span>
                            <span className="font-mono text-white/70">
                              Expires {member.expiresAt.toLocaleDateString()}
                            </span>
                          </>
                        )}
                      </div>

                      {isLastOwner && member.status !== 'revoked' && (
                        <p className="text-[11px] text-[#A78BFA]">
                          Last remaining Owner — cannot be demoted or revoked.
                        </p>
                      )}
                    </div>

                    {/* Owner Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      {!isPrimaryOwner && !isSelf && member.status !== 'revoked' && (
                        <>
                          {/* Role Switcher */}
                          <select
                            aria-label={`Change role for ${member.email}`}
                            value={member.role}
                            disabled={teamBusy || isLastOwner}
                            onChange={(e) => {
                              const nextRole = e.target.value as AdminRole;
                              if (nextRole !== member.role) {
                                setReauthAction({
                                  type: 'change_role',
                                  email: member.email,
                                  role: nextRole,
                                });
                              }
                            }}
                            className="min-h-[38px] rounded-xl border border-white/15 bg-[#12121B] px-2.5 text-xs font-medium text-white outline-none focus:border-[#8B5CF6] disabled:opacity-45"
                          >
                            {ROLE_ORDER.map((roleKey) => (
                              <option key={roleKey} value={roleKey}>
                                {TEAM_ROLE_META[roleKey].label}
                              </option>
                            ))}
                          </select>

                          {/* Expiry Editor */}
                          <div className="flex items-center gap-1 rounded-xl border border-white/12 bg-[#12121B] px-2 py-1">
                            <Calendar className="h-3.5 w-3.5 text-white/45" aria-hidden="true" />
                            <input
                              type="date"
                              min={todayIso}
                              aria-label={`Expiry date for ${member.email}`}
                              value={draftExpiry}
                              onChange={(e) =>
                                setExpiryDrafts((prev) => ({
                                  ...prev,
                                  [member.email]: e.target.value,
                                }))
                              }
                              className="bg-transparent text-[11px] text-white outline-none"
                            />
                            {expiryDirty && (
                              <button
                                type="button"
                                disabled={teamBusy}
                                onClick={() =>
                                  setReauthAction({
                                    type: 'change_expiry',
                                    email: member.email,
                                    expiresDateStr: draftExpiry || null,
                                  })
                                }
                                className="rounded-lg bg-[#5B21B6] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#7C3AED]"
                              >
                                {draftExpiry ? 'Set' : 'Clear'}
                              </button>
                            )}
                          </div>

                          {/* Revoke Access (Immediate sign-out everywhere) */}
                          <button
                            type="button"
                            disabled={teamBusy || isLastOwner}
                            onClick={() =>
                              setReauthAction({ type: 'revoke_teammate', email: member.email })
                            }
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-400/30 bg-red-950/25 px-3 text-xs font-semibold text-red-200 hover:bg-red-950/45 disabled:opacity-40"
                          >
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Revoke</span>
                          </button>
                        </>
                      )}

                      {!isPrimaryOwner && !isSelf && member.status === 'revoked' && (
                        <>
                          <button
                            type="button"
                            disabled={teamBusy}
                            onClick={() =>
                              setReauthAction({
                                type: 'invite_teammate',
                                email: member.email,
                                role: member.role,
                                expiry: '',
                              })
                            }
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#8B5CF6]/45 bg-[#5B21B6]/25 px-3 text-xs font-semibold text-[#DDD6FE] hover:bg-[#5B21B6]/45"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Re-invite</span>
                          </button>
                          {member.role !== 'owner' && (
                            <button
                              type="button"
                              disabled={teamBusy}
                              onClick={() =>
                                setReauthAction({ type: 'delete_teammate', email: member.email })
                              }
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-white/15 px-3 text-xs text-white/70 hover:bg-white/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Remove</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Sub-tab 3: Sending Account (Owner & Admin) */}
      {subTab === 'sending' && canManageSettings && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setReauthAction({ type: 'save_sending' });
          }}
          className="space-y-4 rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Sending account & delivery cap
              </h2>
              <p className="text-xs text-white/55">
                Gmail credentials live only in server secrets (GMAIL_USER & GMAIL_APP_PASSWORD).
                Default daily cap is 400/day.
              </p>
            </div>
            <div className="rounded-xl border border-white/12 bg-[#0A0A0F] px-3.5 py-2 text-xs">
              <span className="text-white/60">Sending account connected: </span>
              <strong
                className={
                  emailStatus?.gmailConnected ? 'text-emerald-300' : 'text-amber-300'
                }
              >
                {emailStatus ? (emailStatus.gmailConnected ? 'Yes' : 'No') : 'Checking...'}
              </strong>
              {emailStatus?.senderEmail && (
                <p className="mt-0.5 font-mono text-[11px] text-[#DDD6FE]">
                  {emailStatus.senderEmail}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-white/70">Sender name</span>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                required
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3.5 text-sm text-white outline-none focus:border-[#8B5CF6]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-white/70">Reply-to email</span>
              <input
                type="email"
                value={replyToEmail}
                onChange={(e) => setReplyToEmail(e.target.value)}
                required
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3.5 text-sm text-white outline-none focus:border-[#8B5CF6]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-white/70">Daily email cap</span>
              <input
                type="number"
                min={0}
                max={100000}
                value={dailyEmailCap}
                onChange={(e) => setDailyEmailCap(e.target.value)}
                required
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] px-3.5 font-mono text-sm text-white outline-none focus:border-[#8B5CF6]"
              />
            </label>
          </div>

          {opsNotice && (
            <p className="flex items-center gap-2 text-xs text-[#DDD6FE]">
              <Check className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
              <span>{opsNotice}</span>
            </p>
          )}
          {opsError && <p className="text-xs text-red-300">{opsError}</p>}

          <button
            type="submit"
            disabled={savingOps}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#8B5CF6]/45 bg-[#5B21B6]/35 px-5 text-xs font-semibold text-white hover:bg-[#5B21B6]/60 disabled:opacity-50"
          >
            {savingOps ? 'Saving...' : 'Save sending account'}
          </button>
        </form>
      )}

      {/* Sub-tab 4: Security & Read-Only Audit Log */}
      {subTab === 'security' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Session & access controls
                </h2>
                <p className="text-xs text-white/55">
                  Google-only auth · 30m idle timeout · Server & Firestore RBAC enforcement active
                </p>
              </div>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => setReauthAction({ type: 'signout_everywhere' })}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-red-400/35 bg-red-950/25 px-4 text-xs font-semibold text-red-200 hover:bg-red-950/45"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign out everywhere</span>
                </button>
              )}
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-[#0A0A0F] p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#A78BFA]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Auth provider</span>
                </p>
                <p className="mt-1 text-xs text-white/80">Google Sign-In only</p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0A0A0F] p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#A78BFA]">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Active role</span>
                </p>
                <p className="mt-1 text-xs text-white/80">{TEAM_ROLE_META[currentRole].label}</p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0A0A0F] p-3.5">
                <p className="text-xs font-semibold text-[#A78BFA]">App Check</p>
                <p className="mt-1 text-xs text-white/80">
                  {isAppCheckConfigured() ? 'reCAPTCHA v3 active' : 'Ready (set site key)'}
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0A0A0F] p-3.5">
                <p className="text-xs font-semibold text-[#A78BFA]">Team coverage</p>
                <p className="mt-1 text-xs text-white/80">
                  {isOwner
                    ? `${activeTeamCount} active / ${admins.length} total`
                    : 'Managed by Owner'}
                </p>
              </div>
            </div>
          </section>

          {/* Read-only Filterable Audit Log */}
          <section className="rounded-2xl border border-white/12 bg-[#12121B] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">Audit log</h2>
                <p className="text-xs text-white/55">
                  Immutable log of logins, invites, role changes, revocations, exports & PII reveals
                </p>
              </div>
              <History className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter by email, target, IP, or device..."
                  className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0A0A0F] pl-9 pr-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
                />
              </div>

              <select
                aria-label="Filter audit action"
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                className="min-h-[42px] rounded-xl border border-white/15 bg-[#0A0A0F] px-3 text-xs text-white outline-none focus:border-[#8B5CF6]"
              >
                <option value="all">All actions</option>
                {Object.entries(AUDIT_ACTION_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {filteredAuditLogs.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-white/12 bg-[#0A0A0F]/60 px-4 py-10 text-center text-xs text-white/50">
                No audit events match this filter yet.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-medium text-white/50">
                      <th className="py-2.5 pr-3">Time</th>
                      <th className="px-3 py-2.5">Actor</th>
                      <th className="px-3 py-2.5">Action</th>
                      <th className="px-3 py-2.5">Target</th>
                      <th className="pl-3 py-2.5">IP · Device</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {filteredAuditLogs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-white/[0.02]">
                        <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-[11px] text-white/60 tabular-nums">
                          {entry.timestamp ? entry.timestamp.toLocaleString() : 'Just now'}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-white/85">
                          {entry.adminEmail}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[#DDD6FE]">
                          {AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
                        </td>
                        <td className="max-w-[240px] truncate px-3 py-2.5 text-white/75">
                          {entry.target || '—'}
                        </td>
                        <td className="whitespace-nowrap pl-3 py-2.5 font-mono text-[11px] text-white/55">
                          {entry.ip} · {entry.device}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      <ReauthModal
        open={Boolean(reauthAction)}
        actionTitle={
          reauthAction?.type === 'save_sending'
            ? 'Update sending account'
            : reauthAction?.type === 'invite_teammate'
            ? `Invite ${reauthAction.email}`
            : reauthAction?.type === 'change_role'
            ? `Change role for ${reauthAction.email}`
            : reauthAction?.type === 'change_expiry'
            ? `Update access expiry for ${reauthAction.email}`
            : reauthAction?.type === 'revoke_teammate'
            ? `Revoke ${reauthAction.email}`
            : reauthAction?.type === 'delete_teammate'
            ? `Remove ${reauthAction.email}`
            : 'Sign out everywhere'
        }
        actionDescription={
          reauthAction?.type === 'signout_everywhere'
            ? 'This invalidates all active /admin sessions on other browsers and devices and signs you out here.'
            : reauthAction?.type === 'revoke_teammate'
            ? 'Revoking immediately terminates this teammate’s active sessions everywhere and blocks future sign-ins until re-invited.'
            : 'Changing team access or sending account details requires fresh Google verification and is recorded in the audit log.'
        }
        onClose={() => setReauthAction(null)}
        onVerified={async () => {
          if (!reauthAction) return;
          if (reauthAction.type === 'save_sending') {
            await executeSaveOperations();
          } else if (reauthAction.type === 'invite_teammate') {
            await executeInviteTeammate(
              reauthAction.email,
              reauthAction.role,
              reauthAction.expiry
            );
          } else if (reauthAction.type === 'change_role') {
            await executeChangeRole(reauthAction.email, reauthAction.role);
          } else if (reauthAction.type === 'change_expiry') {
            await executeChangeExpiry(reauthAction.email, reauthAction.expiresDateStr);
          } else if (reauthAction.type === 'revoke_teammate') {
            await executeRevokeTeammate(reauthAction.email);
          } else if (reauthAction.type === 'delete_teammate') {
            await executeDeleteTeammate(reauthAction.email);
          } else if (reauthAction.type === 'signout_everywhere') {
            await signOutEverywhere(operationsSettings);
          }
        }}
      />
    </div>
  );
}
