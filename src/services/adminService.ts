import {
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { eventConfig, type PartnerItem, type StageOption } from '../config/eventConfig';
import {
  DEFAULT_PUBLIC_SETTINGS,
  type PublicEventSettings,
} from '../contexts/EventSettingsContext';
import {
  auth,
  db,
  getAppCheckHeaders,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type { UtmParams } from '../utils/attribution';
import { getClientDeviceSummary, maskEmail } from '../utils/piiMask';
import { validateEmail, validateWhatsApp } from '../utils/registrationValidation';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'kickstartcong@gmail.com';

export type AdminRole = 'owner' | 'admin' | 'editor' | 'checkin' | 'viewer';
export type TeamMemberStatus = 'invited' | 'active' | 'revoked';

export const TEAM_ROLE_META: Record<
  AdminRole,
  { label: string; description: string }
> = {
  owner: {
    label: 'Owner',
    description: 'Everything, including managing team, sending account & deleting registrants',
  },
  admin: {
    label: 'Admin',
    description: 'Everything except team, sending account & deleting registrants',
  },
  editor: {
    label: 'Email manager',
    description: 'Emails tab and registrants (read only)',
  },
  checkin: {
    label: 'Check-in',
    description: 'Check-in tab only',
  },
  viewer: {
    label: 'Viewer',
    description: 'Overview and Channels only, no personal data',
  },
};

export type AuditLogAction =
  | 'login'
  | 'denied_login'
  | 'export'
  | 'resend'
  | 'delete'
  | 'template_edit'
  | 'settings_change'
  | 'campaign_send'
  | 'reveal_pii'
  | 'admin_change'
  | 'team_invite'
  | 'team_role_change'
  | 'team_expiry_change'
  | 'team_revoke'
  | 'signout_everywhere';

export interface AuditLogRecord {
  id: string;
  timestamp: Date | null;
  adminEmail: string;
  action: AuditLogAction;
  target: string;
  ip: string;
  device: string;
}

export interface AdminRegistration {
  id: string;
  name: string;
  email: string;
  whatsapp: string;
  stage: StageOption['id'];
  industry: string;
  challenge: string;
  selfReportedSource: string;
  selfReportedOther: string;
  friendReferral: string;
  utm: UtmParams;
  referredBy: string;
  referrer: string;
  landingPath: string;
  channel: string;
  ticketNumber: string;
  consentAt: Date | null;
  createdAt: Date | null;
  attendance: {
    day1: boolean;
    day2: boolean;
    day3: boolean;
  };
  emailStatus: 'pending' | 'sent' | 'opened' | 'bounced';
  sequence: string;
  unsubscribed: boolean;
  unsubscribedAt: Date | null;
  unsubscribeToken: string;
}

export interface DailyChannelMetric {
  day: string;
  channel: string;
  count: number;
  formStarts: number;
  updatedAt: Date | null;
}

export interface FunnelEventRecord {
  id: string;
  type: 'form_started';
  day: string;
  channel: string;
  utm: UtmParams;
  referredBy: string;
  landingPath: string;
  createdAt: Date | null;
}

export interface EmailLogRecord {
  id: string;
  registrationId: string;
  templateId: string;
  sequence: string;
  campaignId: string;
  email: string;
  subject: string;
  type: string;
  channel: string;
  stage: string;
  status: 'pending' | 'sent' | 'opened' | 'bounced' | 'failed';
  messageId: string;
  error: string;
  sentAt: Date | null;
  openedAt: Date | null;
  clickedAt: Date | null;
  bouncedAt: Date | null;
}

export interface ConfirmationResendRecord {
  id: string;
  email: string;
  type: string;
  ticketNumber: string;
  registrationId: string;
  status: string;
  requestedAt: Date | null;
}

export interface AdminUserRecord {
  email: string;
  role: AdminRole;
  status: TeamMemberStatus;
  expiresAt: Date | null;
  lastSignInAt: Date | null;
  revokedAtMs: number;
  addedBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface OperationsSettings {
  senderName: string;
  replyToEmail: string;
  dailyEmailCap: number;
  sessionRevokedBeforeMs?: number;
}

export const DEFAULT_OPERATIONS_SETTINGS: OperationsSettings = {
  senderName: eventConfig.brand.host,
  replyToEmail: eventConfig.brand.contactEmail,
  dailyEmailCap: 400,
  sessionRevokedBeforeMs: 0,
};

export interface AdminDashboardDataset {
  registrations: AdminRegistration[];
  channelMetrics: DailyChannelMetric[];
  funnelEvents: FunnelEventRecord[];
  emailLogs: EmailLogRecord[];
  resends: ConfirmationResendRecord[];
  admins: AdminUserRecord[];
  auditLogs: AuditLogRecord[];
  publicSettings: PublicEventSettings;
  operationsSettings: OperationsSettings;
}

export interface AdminSessionVerificationResult {
  authorized: boolean;
  role: AdminRole;
  authSource?: string;
  ip: string;
  device: string;
  revokedSession?: boolean;
  expiredSession?: boolean;
}

let cachedClientMeta: { ip: string; device: string } | null = null;

function parseTimestamp(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    try {
      return (value as { toDate: () => Date }).toDate();
    } catch {
      return null;
    }
  }
  return null;
}

function parsePartners(raw: unknown): PartnerItem[] {
  if (!Array.isArray(raw)) return DEFAULT_PUBLIC_SETTINGS.partners;
  const result: PartnerItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as { name?: unknown; url?: unknown };
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) continue;
    const url = typeof obj.url === 'string' ? obj.url.trim() : '';
    result.push(url ? { name, url } : { name });
  }
  return result.length > 0 ? result : DEFAULT_PUBLIC_SETTINGS.partners;
}

export function normalizeRole(value: unknown): AdminRole {
  if (
    value === 'owner' ||
    value === 'admin' ||
    value === 'editor' ||
    value === 'checkin' ||
    value === 'viewer'
  ) {
    return value;
  }
  return 'viewer';
}

function normalizeTeamStatus(value: unknown): TeamMemberStatus {
  if (value === 'invited' || value === 'revoked') return value;
  return 'active';
}

function toEndOfUtcDay(dateStr: string): Timestamp {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    throw new Error('Invalid expiry date.');
  }
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999));
  return Timestamp.fromDate(dt);
}

export function getActiveOwnersCount(admins: AdminUserRecord[]): number {
  const now = Date.now();
  return admins.filter((a) => {
    if (a.role !== 'owner') return false;
    if (a.status === 'revoked') return false;
    if (a.expiresAt && a.expiresAt.getTime() <= now) return false;
    return true;
  }).length;
}

export async function signInAdminWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutAdmin(): Promise<void> {
  cachedClientMeta = null;
  await signOut(auth);
}

export async function reauthenticateAdminWithGoogle(): Promise<User> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('No active session. Please sign in again.');
  }
  const result = await reauthenticateWithPopup(user, googleProvider);
  await result.user.getIdToken(true);
  return result.user;
}

async function fetchClientMeta(): Promise<{ ip: string; device: string }> {
  if (cachedClientMeta) return cachedClientMeta;
  const fallback = { ip: 'unknown', device: getClientDeviceSummary() };
  const user = auth.currentUser;
  if (!user) return fallback;

  try {
    const idToken = await user.getIdToken();
    const appCheckHeaders = await getAppCheckHeaders();
    const res = await fetch('/api/admin/client-meta', {
      headers: {
        Authorization: `Bearer ${idToken}`,
        ...appCheckHeaders,
      },
    });
    if (res.ok) {
      const data = (await res.json()) as { ip?: string; device?: string };
      cachedClientMeta = {
        ip: (data.ip || 'unknown').slice(0, 64),
        device: (data.device || fallback.device).slice(0, 180),
      };
      return cachedClientMeta;
    }
  } catch {
    // Fallback cleanly
  }
  return fallback;
}

export async function recordAuditLogEntry(params: {
  action: AuditLogAction;
  target: string;
  ip?: string;
  device?: string;
  explicitEmail?: string;
}): Promise<AuditLogRecord | null> {
  const user = auth.currentUser;
  const email = (params.explicitEmail || user?.email || '').trim().toLowerCase();
  if (!email) return null;

  const meta =
    params.ip && params.device
      ? { ip: params.ip.slice(0, 64), device: params.device.slice(0, 180) }
      : await fetchClientMeta();

  const logRef = doc(collection(db, 'auditLog'));
  const cleanTarget = params.target.trim().slice(0, 200);

  try {
    await setDoc(logRef, {
      timestamp: serverTimestamp(),
      adminEmail: email,
      action: params.action,
      target: cleanTarget,
      ip: meta.ip,
      device: meta.device,
    });
    return {
      id: logRef.id,
      timestamp: new Date(),
      adminEmail: email,
      action: params.action,
      target: cleanTarget,
      ip: meta.ip,
      device: meta.device,
    };
  } catch {
    return null;
  }
}

async function syncTeamCustomClaimsViaServer(params: {
  email: string;
  role: AdminRole | null;
  revoked?: boolean;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const idToken = await user.getIdToken();
    const appCheckHeaders = await getAppCheckHeaders();
    await fetch('/api/admin/team/sync-claims', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        ...appCheckHeaders,
      },
      body: JSON.stringify(params),
    });
  } catch {
    // Non-blocking on Starter Tier
  }
}

export async function verifyAdminSessionWithServer(
  user: User,
  options?: { recordLoginEvent?: boolean }
): Promise<AdminSessionVerificationResult> {
  const email = user.email?.trim().toLowerCase() ?? '';
  if (!email || !user.emailVerified) {
    return {
      authorized: false,
      role: 'viewer',
      ip: 'unknown',
      device: getClientDeviceSummary(),
    };
  }

  const idToken = await user.getIdToken();
  const appCheckHeaders = await getAppCheckHeaders();

  const res = await fetch('/api/admin/auth/session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...appCheckHeaders,
    },
    body: '{}',
  });

  const data = (await res.json().catch(() => ({}))) as {
    authorized?: boolean;
    code?: string;
    error?: string;
    retryAfterSeconds?: number;
    role?: AdminRole;
    status?: TeamMemberStatus;
    expiresAtMs?: number | null;
    revokedAtMs?: number;
    authSource?: string;
    customClaimsSynced?: boolean;
    ip?: string;
    device?: string;
  };

  if (res.status === 429) {
    const waitSeconds =
      typeof data.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0
        ? data.retryAfterSeconds
        : 60;
    const rateErr = new Error(
      data.error || 'Too many failed sign-in attempts. Please wait before trying again.'
    ) as Error & { retryAfterSeconds?: number; code?: string };
    rateErr.retryAfterSeconds = waitSeconds;
    rateErr.code = 'TOO_MANY_FAILED_ATTEMPTS';
    throw rateErr;
  }

  const ip = (data.ip || 'unknown').slice(0, 64);
  const device = (data.device || getClientDeviceSummary()).slice(0, 180);

  if (!res.ok || !data.authorized) {
    const isRevoked =
      data.code === 'ACCESS_REVOKED' || data.code === 'SESSION_REVOKED';
    const isExpired = data.code === 'ACCESS_EXPIRED';

    await recordAuditLogEntry({
      action: 'denied_login',
      target: `Denied (${data.code ?? 'UNAUTHORIZED'} · ${maskEmail(email)})`,
      ip,
      device,
      explicitEmail: email,
    });

    return {
      authorized: false,
      role: 'viewer',
      ip,
      device,
      revokedSession: isRevoked,
      expiredSession: isExpired,
    };
  }

  if (data.customClaimsSynced) {
    await user.getIdToken(true);
  }

  cachedClientMeta = { ip, device };
  const role = normalizeRole(data.role);

  // Activate pending invite or record latest Google sign-in timestamp on /admins/{email}
  try {
    const selfRef = doc(db, 'admins', email);
    const selfSnap = await getDoc(selfRef);

    if (!selfSnap.exists() && email === BOOTSTRAPPED_ADMIN_EMAIL) {
      await setDoc(selfRef, {
        email: BOOTSTRAPPED_ADMIN_EMAIL,
        role: 'owner',
        status: 'active',
        expiresAt: null,
        lastSignInAt: serverTimestamp(),
        revokedAtMs: 0,
        addedBy: BOOTSTRAPPED_ADMIN_EMAIL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (selfSnap.exists()) {
      const existingData = selfSnap.data();
      const missingRevokedField = typeof existingData.revokedAtMs !== 'number';
      await updateDoc(selfRef, {
        status: 'active',
        lastSignInAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        ...(missingRevokedField ? { revokedAtMs: 0 } : {}),
      });
    }
  } catch {
    // Rules still protect access; non-fatal if read-only claim fallback
  }

  // Check global "Sign out everywhere" watermark for Owners (settings/operations is Owner-only)
  if (role === 'owner') {
    try {
      const opsSnap = await getDoc(doc(db, 'settings', 'operations'));
      if (opsSnap.exists()) {
        const revokedBeforeMs = Number(opsSnap.data().sessionRevokedBeforeMs || 0);
        const lastSignInMs = user.metadata.lastSignInTime
          ? Date.parse(user.metadata.lastSignInTime)
          : 0;
        if (revokedBeforeMs > 0 && lastSignInMs > 0 && lastSignInMs + 999 < revokedBeforeMs) {
          return {
            authorized: false,
            role,
            ip,
            device,
            revokedSession: true,
          };
        }
      }
    } catch {
      // Proceed if not initialized yet
    }
  }

  if (options?.recordLoginEvent) {
    await recordAuditLogEntry({
      action: 'login',
      target: `role:${role} (${data.authSource ?? 'verified'})`,
      ip,
      device,
      explicitEmail: email,
    });
  }

  return {
    authorized: true,
    role,
    authSource: data.authSource,
    ip,
    device,
  };
}

function mapRegistrationDoc(docSnap: { id: string; data: () => Record<string, unknown> }): AdminRegistration {
  const d = docSnap.data();
  const utmRaw = (d.utm ?? {}) as Record<string, unknown>;
  const attRaw = (d.attendance ?? {}) as Record<string, unknown>;
  const rawStage = String(d.stage ?? 'other');
  const stage: StageOption['id'] =
    rawStage === 'aspiring' || rawStage === 'existing' ? rawStage : 'other';
  const rawEmailStatus = String(d.emailStatus ?? 'pending');
  const emailStatus: AdminRegistration['emailStatus'] =
    rawEmailStatus === 'sent' || rawEmailStatus === 'opened' || rawEmailStatus === 'bounced'
      ? rawEmailStatus
      : 'pending';

  return {
    id: docSnap.id,
    name: String(d.name ?? ''),
    email: String(d.email ?? ''),
    whatsapp: String(d.whatsapp ?? ''),
    stage,
    industry: String(d.industry ?? ''),
    challenge: String(d.challenge ?? ''),
    selfReportedSource: String(d.selfReportedSource ?? ''),
    selfReportedOther: String(d.selfReportedOther ?? ''),
    friendReferral: String(d.friendReferral ?? ''),
    utm: {
      source: String(utmRaw.source ?? ''),
      medium: String(utmRaw.medium ?? ''),
      campaign: String(utmRaw.campaign ?? ''),
    },
    referredBy: String(d.referredBy ?? ''),
    referrer: String(d.referrer ?? ''),
    landingPath: String(d.landingPath ?? ''),
    channel: String(d.channel ?? 'direct'),
    ticketNumber: String(d.ticketNumber ?? ''),
    consentAt: parseTimestamp(d.consentAt),
    createdAt: parseTimestamp(d.createdAt),
    attendance: {
      day1: Boolean(attRaw.day1),
      day2: Boolean(attRaw.day2),
      day3: Boolean(attRaw.day3),
    },
    emailStatus,
    sequence: String(d.sequence ?? 'A'),
    unsubscribed: Boolean(d.unsubscribed),
    unsubscribedAt: parseTimestamp(d.unsubscribedAt),
    unsubscribeToken: typeof d.unsubscribeToken === 'string' ? d.unsubscribeToken : '',
  };
}

async function backfillMissingRegistrationStats(registrations: AdminRegistration[]): Promise<void> {
  if (registrations.length === 0) return;
  try {
    const existingStatsSnap = await getDocs(collection(db, 'registration_stats'));
    const existingIds = new Set(existingStatsSnap.docs.map((d) => d.id));
    const missing = registrations.filter((r) => !existingIds.has(r.id));
    if (missing.length === 0) return;

    const batch = writeBatch(db);
    for (const reg of missing.slice(0, 400)) {
      batch.set(doc(db, 'registration_stats', reg.id), {
        stage: reg.stage,
        industry: reg.industry || 'Other',
        channel: reg.channel || 'direct',
        selfReportedSource: reg.selfReportedSource || 'Other',
        referredBy: reg.referredBy || '',
        attendance: reg.attendance,
        emailStatus: reg.emailStatus,
        createdAt: reg.createdAt ? Timestamp.fromDate(reg.createdAt) : serverTimestamp(),
      });
    }
    await batch.commit();
  } catch {
    // Non-critical background sync
  }
}

export async function loadAdminDashboardData(role: AdminRole): Promise<AdminDashboardDataset> {
  const canReadRegistrations = role !== 'viewer';
  const canReadAnalytics = role === 'owner' || role === 'admin' || role === 'viewer';
  const canReadEmails = role === 'owner' || role === 'admin' || role === 'editor';
  const canReadAudit = role === 'owner' || role === 'admin';
  const canReadTeam = role === 'owner';
  const canReadOperations = role === 'owner' || role === 'admin';

  let registrations: AdminRegistration[] = [];

  if (canReadRegistrations) {
    try {
      const regsSnap = await getDocs(collection(db, 'registrations'));
      registrations = regsSnap.docs.map((docSnap) =>
        mapRegistrationDoc({ id: docSnap.id, data: () => docSnap.data() })
      );
      if (role === 'owner' || role === 'admin') {
        void backfillMissingRegistrationStats(registrations);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'registrations');
    }
  } else {
    // Viewer strictly reads non-PII registration_stats only
    try {
      const statsSnap = await getDocs(collection(db, 'registration_stats'));
      registrations = statsSnap.docs.map((docSnap) => {
        const d = docSnap.data();
        const attRaw = (d.attendance ?? {}) as Record<string, unknown>;
        const rawStage = String(d.stage ?? 'other');
        const stage: StageOption['id'] =
          rawStage === 'aspiring' || rawStage === 'existing' ? rawStage : 'other';
        const rawEmailStatus = String(d.emailStatus ?? 'pending');
        const emailStatus: AdminRegistration['emailStatus'] =
          rawEmailStatus === 'sent' || rawEmailStatus === 'opened' || rawEmailStatus === 'bounced'
            ? rawEmailStatus
            : 'pending';

        return {
          id: docSnap.id,
          name: '',
          email: '',
          whatsapp: '',
          stage,
          industry: String(d.industry ?? ''),
          challenge: '',
          selfReportedSource: String(d.selfReportedSource ?? ''),
          selfReportedOther: '',
          friendReferral: '',
          utm: { source: '', medium: '', campaign: '' },
          referredBy: String(d.referredBy ?? ''),
          referrer: '',
          landingPath: '',
          channel: String(d.channel ?? 'direct'),
          ticketNumber: '',
          consentAt: null,
          createdAt: parseTimestamp(d.createdAt),
          attendance: {
            day1: Boolean(attRaw.day1),
            day2: Boolean(attRaw.day2),
            day3: Boolean(attRaw.day3),
          },
          emailStatus,
          sequence: 'A',
          unsubscribed: false,
          unsubscribedAt: null,
          unsubscribeToken: '',
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'registration_stats');
    }
  }

  registrations.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));

  let channelMetrics: DailyChannelMetric[] = [];
  let funnelEvents: FunnelEventRecord[] = [];
  if (canReadAnalytics) {
    try {
      const channelsSnap = await getDocs(collectionGroup(db, 'channels'));
      channelMetrics = channelsSnap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          day: String(d.day ?? ''),
          channel: String(d.channel ?? docSnap.id),
          count: typeof d.count === 'number' ? d.count : 0,
          formStarts: typeof d.formStarts === 'number' ? d.formStarts : 0,
          updatedAt: parseTimestamp(d.updatedAt),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'visits/*/channels');
    }

    try {
      const funnelSnap = await getDocs(collection(db, 'funnel_events'));
      funnelEvents = funnelSnap.docs.map((docSnap) => {
        const d = docSnap.data();
        const utmRaw = (d.utm ?? {}) as Record<string, unknown>;
        return {
          id: docSnap.id,
          type: 'form_started',
          day: String(d.day ?? ''),
          channel: String(d.channel ?? 'direct'),
          utm: {
            source: String(utmRaw.source ?? ''),
            medium: String(utmRaw.medium ?? ''),
            campaign: String(utmRaw.campaign ?? ''),
          },
          referredBy: String(d.referredBy ?? ''),
          landingPath: String(d.landingPath ?? ''),
          createdAt: parseTimestamp(d.createdAt),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'funnel_events');
    }
  }

  let emailLogs: EmailLogRecord[] = [];
  let resends: ConfirmationResendRecord[] = [];
  if (canReadEmails) {
    try {
      const emailLogsSnap = await getDocs(collection(db, 'email_logs'));
      emailLogs = emailLogsSnap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const rawStatus = String(d.status ?? 'pending');
          const status: EmailLogRecord['status'] =
            rawStatus === 'sent' ||
            rawStatus === 'opened' ||
            rawStatus === 'bounced' ||
            rawStatus === 'failed'
              ? rawStatus
              : 'pending';
          return {
            id: docSnap.id,
            registrationId: String(d.registrationId ?? ''),
            templateId: String(d.templateId ?? ''),
            sequence: String(d.sequence ?? ''),
            campaignId: String(d.campaignId ?? ''),
            email: String(d.email ?? ''),
            subject: String(d.subject ?? ''),
            type: String(d.type ?? 'confirmation'),
            channel: String(d.channel ?? ''),
            stage: String(d.stage ?? ''),
            status,
            messageId: String(d.messageId ?? ''),
            error: String(d.error ?? ''),
            sentAt: parseTimestamp(d.sentAt),
            openedAt: parseTimestamp(d.openedAt),
            clickedAt: parseTimestamp(d.clickedAt),
            bouncedAt: parseTimestamp(d.bouncedAt),
          };
        })
        .sort((a, b) => (b.sentAt?.getTime() ?? 0) - (a.sentAt?.getTime() ?? 0));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'email_logs');
    }

    try {
      const resendsSnap = await getDocs(collection(db, 'confirmation_resends'));
      resends = resendsSnap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            email: String(d.email ?? ''),
            type: String(d.type ?? 'confirmation'),
            ticketNumber: String(d.ticketNumber ?? ''),
            registrationId: String(d.registrationId ?? ''),
            status: String(d.status ?? 'pending'),
            requestedAt: parseTimestamp(d.requestedAt),
          };
        })
        .sort((a, b) => (b.requestedAt?.getTime() ?? 0) - (a.requestedAt?.getTime() ?? 0));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'confirmation_resends');
    }
  }

  let admins: AdminUserRecord[] = [];
  if (canReadTeam) {
    try {
      const adminsSnap = await getDocs(collection(db, 'admins'));
      admins = adminsSnap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          email: String(d.email ?? docSnap.id).toLowerCase(),
          role: normalizeRole(d.role),
          status: normalizeTeamStatus(d.status),
          expiresAt: parseTimestamp(d.expiresAt),
          lastSignInAt: parseTimestamp(d.lastSignInAt),
          revokedAtMs: typeof d.revokedAtMs === 'number' ? d.revokedAtMs : 0,
          addedBy: String(d.addedBy ?? ''),
          createdAt: parseTimestamp(d.createdAt),
          updatedAt: parseTimestamp(d.updatedAt),
        };
      });
      if (!admins.some((a) => a.email === BOOTSTRAPPED_ADMIN_EMAIL)) {
        admins.unshift({
          email: BOOTSTRAPPED_ADMIN_EMAIL,
          role: 'owner',
          status: 'active',
          expiresAt: null,
          lastSignInAt: null,
          revokedAtMs: 0,
          addedBy: BOOTSTRAPPED_ADMIN_EMAIL,
          createdAt: null,
          updatedAt: null,
        });
      }
      admins.sort((a, b) => {
        if (a.email === BOOTSTRAPPED_ADMIN_EMAIL) return -1;
        if (b.email === BOOTSTRAPPED_ADMIN_EMAIL) return 1;
        return a.email.localeCompare(b.email);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'admins');
    }
  }

  let auditLogs: AuditLogRecord[] = [];
  if (canReadAudit) {
    try {
      const auditSnap = await getDocs(
        query(collection(db, 'auditLog'), orderBy('timestamp', 'desc'), limit(250))
      );
      auditLogs = auditSnap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          timestamp: parseTimestamp(d.timestamp),
          adminEmail: String(d.adminEmail ?? ''),
          action: String(d.action ?? 'settings_change') as AuditLogAction,
          target: String(d.target ?? ''),
          ip: String(d.ip ?? ''),
          device: String(d.device ?? ''),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'auditLog');
    }
  }

  let publicSettings = DEFAULT_PUBLIC_SETTINGS;
  try {
    const publicSettingSnap = await getDoc(doc(db, 'settings', 'public'));
    if (publicSettingSnap.exists()) {
      const d = publicSettingSnap.data();
      publicSettings = {
        whatsappCommunityUrl:
          typeof d.whatsappCommunityUrl === 'string' && d.whatsappCommunityUrl.trim()
            ? d.whatsappCommunityUrl.trim()
            : DEFAULT_PUBLIC_SETTINGS.whatsappCommunityUrl,
        dateLabel:
          typeof d.dateLabel === 'string' && d.dateLabel.trim()
            ? d.dateLabel.trim()
            : DEFAULT_PUBLIC_SETTINGS.dateLabel,
        timeLabel:
          typeof d.timeLabel === 'string' && d.timeLabel.trim()
            ? d.timeLabel.trim()
            : DEFAULT_PUBLIC_SETTINGS.timeLabel,
        datesConfirmed:
          typeof d.datesConfirmed === 'boolean'
            ? d.datesConfirmed
            : DEFAULT_PUBLIC_SETTINGS.datesConfirmed,
        countdownTargetIso:
          typeof d.countdownTargetIso === 'string' && d.countdownTargetIso.trim()
            ? d.countdownTargetIso.trim()
            : DEFAULT_PUBLIC_SETTINGS.countdownTargetIso,
        partners: parsePartners(d.partners),
        registrationOpen:
          typeof d.registrationOpen === 'boolean'
            ? d.registrationOpen
            : DEFAULT_PUBLIC_SETTINGS.registrationOpen,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/public');
  }

  let operationsSettings = DEFAULT_OPERATIONS_SETTINGS;
  if (canReadOperations) {
    try {
      const opsSettingSnap = await getDoc(doc(db, 'settings', 'operations'));
      if (opsSettingSnap.exists()) {
        const d = opsSettingSnap.data();
        operationsSettings = {
          senderName:
            typeof d.senderName === 'string' && d.senderName.trim()
              ? d.senderName.trim()
              : DEFAULT_OPERATIONS_SETTINGS.senderName,
          replyToEmail:
            typeof d.replyToEmail === 'string' && d.replyToEmail.trim()
              ? d.replyToEmail.trim()
              : DEFAULT_OPERATIONS_SETTINGS.replyToEmail,
          dailyEmailCap:
            typeof d.dailyEmailCap === 'number' && Number.isFinite(d.dailyEmailCap)
              ? Math.max(0, Math.min(100000, Math.round(d.dailyEmailCap)))
              : DEFAULT_OPERATIONS_SETTINGS.dailyEmailCap,
          sessionRevokedBeforeMs:
            typeof d.sessionRevokedBeforeMs === 'number' ? d.sessionRevokedBeforeMs : 0,
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'settings/operations');
    }
  }

  return {
    registrations,
    channelMetrics,
    funnelEvents,
    emailLogs,
    resends,
    admins,
    auditLogs,
    publicSettings,
    operationsSettings,
  };
}

export async function toggleRegistrantAttendance(
  registrationId: string,
  dayKey: 'day1' | 'day2' | 'day3',
  attended: boolean
): Promise<void> {
  const path = `registrations/${registrationId}`;
  try {
    await updateDoc(doc(db, 'registrations', registrationId), {
      [`attendance.${dayKey}`]: attended,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  // Keep Viewer-readable registration_stats synced
  try {
    await updateDoc(doc(db, 'registration_stats', registrationId), {
      [`attendance.${dayKey}`]: attended,
    });
  } catch {
    // Non-critical if legacy stat doc wasn't backfilled yet
  }
}

export async function updateRegistrantDetails(
  registrationId: string,
  updates: {
    name: string;
    whatsapp: string;
    stage: StageOption['id'];
    industry: string;
    challenge: string;
  }
): Promise<{
  name: string;
  whatsapp: string;
  stage: StageOption['id'];
  industry: string;
  challenge: string;
}> {
  const cleanName = updates.name.trim().replace(/\s+/g, ' ').slice(0, 120);
  if (cleanName.length < 2) {
    throw new Error('Name must be at least 2 characters.');
  }

  const waCheck = validateWhatsApp(updates.whatsapp, '+234');
  if (!waCheck.valid) {
    throw new Error(waCheck.error ?? 'Invalid WhatsApp number.');
  }

  const cleanIndustry = updates.industry.trim().slice(0, 80);
  if (cleanIndustry.length < 2) {
    throw new Error('Industry must be at least 2 characters.');
  }

  const cleanChallenge = updates.challenge.trim().slice(0, 300);
  if (cleanChallenge.length < 10) {
    throw new Error('Challenge must be at least 10 characters.');
  }

  const path = `registrations/${registrationId}`;
  try {
    await updateDoc(doc(db, 'registrations', registrationId), {
      name: cleanName,
      whatsapp: waCheck.normalized,
      stage: updates.stage,
      industry: cleanIndustry,
      challenge: cleanChallenge,
    });

    try {
      await updateDoc(doc(db, 'registration_stats', registrationId), {
        stage: updates.stage,
        industry: cleanIndustry,
      });
    } catch {
      // Ignore if legacy doc has no stats mirror yet
    }

    return {
      name: cleanName,
      whatsapp: waCheck.normalized,
      stage: updates.stage,
      industry: cleanIndustry,
      challenge: cleanChallenge,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRegistrantAndTicket(
  registrationId: string,
  ticketNumber: string
): Promise<AuditLogRecord | null> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'registrations', registrationId));
  batch.delete(doc(db, 'registration_stats', registrationId));
  if (ticketNumber.trim()) {
    batch.delete(doc(db, 'tickets', ticketNumber.trim().toUpperCase()));
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `registrations/${registrationId}`);
  }

  return recordAuditLogEntry({
    action: 'delete',
    target: ticketNumber || registrationId.slice(0, 12),
  });
}

export async function queueAdminResendAction(params: {
  email: string;
  type: 'confirmation' | 'ticket';
  ticketNumber?: string;
  registrationId?: string;
}): Promise<{ resend: ConfirmationResendRecord; audit: AuditLogRecord | null }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const resendRef = doc(collection(db, 'confirmation_resends'));
  const path = `confirmation_resends/${resendRef.id}`;

  try {
    await setDoc(resendRef, {
      email: cleanEmail,
      type: params.type,
      ticketNumber: params.ticketNumber ?? '',
      registrationId: params.registrationId ?? '',
      requestedAt: serverTimestamp(),
      status: 'pending',
    });

    const audit = await recordAuditLogEntry({
      action: 'resend',
      target: `${params.type}:${params.ticketNumber || maskEmail(cleanEmail)}`,
    });

    return {
      resend: {
        id: resendRef.id,
        email: cleanEmail,
        type: params.type,
        ticketNumber: params.ticketNumber ?? '',
        registrationId: params.registrationId ?? '',
        status: 'pending',
        requestedAt: new Date(),
      },
      audit,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function sendAdminEmailViaServer(params: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  senderName?: string;
}): Promise<{ messageId?: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in.');

  const idToken = await user.getIdToken();
  const appCheckHeaders = await getAppCheckHeaders();

  const res = await fetch('/api/admin/email/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...appCheckHeaders,
    },
    body: JSON.stringify(params),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    messageId?: string;
  };

  if (!res.ok) {
    throw new Error(payload.error || 'Could not dispatch email.');
  }

  await recordAuditLogEntry({
    action: 'campaign_send',
    target: `${maskEmail(params.to)} · ${params.subject.slice(0, 60)}`,
  });

  return { messageId: payload.messageId };
}

export async function exportRegistrationsViaServer(params: {
  headers: string[];
  rows: Array<Array<string>>;
  filterSummary: string;
}): Promise<{ blob: Blob; audit: AuditLogRecord | null }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in.');

  const idToken = await user.getIdToken(true);
  const appCheckHeaders = await getAppCheckHeaders();

  const res = await fetch('/api/admin/export-csv', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...appCheckHeaders,
    },
    body: JSON.stringify({
      headers: params.headers,
      rows: params.rows,
    }),
  });

  if (!res.ok) {
    const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errPayload.error || 'CSV export was rejected by the server.');
  }

  const blob = await res.blob();
  const audit = await recordAuditLogEntry({
    action: 'export',
    target: `${params.rows.length} rows (${params.filterSummary})`,
  });

  return { blob, audit };
}

export async function inviteTeammate(params: {
  rawEmail: string;
  role: AdminRole;
  expiresDateStr?: string;
  addedByEmail: string;
}): Promise<{ member: AdminUserRecord; audit: AuditLogRecord | null }> {
  const emailCheck = validateEmail(params.rawEmail);
  if (!emailCheck.valid) {
    throw new Error(emailCheck.error ?? 'Enter a valid Google email address.');
  }

  const normalized = emailCheck.normalized;
  const expiresTimestamp = params.expiresDateStr?.trim()
    ? toEndOfUtcDay(params.expiresDateStr.trim())
    : null;
  if (expiresTimestamp && expiresTimestamp.toMillis() <= Date.now()) {
    throw new Error('Expiry date must be today or a future date.');
  }

  const path = `admins/${normalized}`;
  const cleanAddedBy = params.addedByEmail.trim().toLowerCase();

  try {
    const memberRef = doc(db, 'admins', normalized);
    const existingSnap = await getDoc(memberRef);

    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (normalized === BOOTSTRAPPED_ADMIN_EMAIL && params.role !== 'owner') {
        throw new Error('The primary owner must keep the Owner role.');
      }
      if (auth.currentUser?.email?.toLowerCase() === normalized) {
        throw new Error('You cannot re-invite your own active session.');
      }
      await updateDoc(memberRef, {
        role: params.role,
        status: 'invited',
        expiresAt: expiresTimestamp,
        lastSignInAt: existingData.lastSignInAt ?? null,
        revokedAtMs: 0,
        addedBy: cleanAddedBy,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(memberRef, {
        email: normalized,
        role: params.role,
        status: 'invited',
        expiresAt: expiresTimestamp,
        lastSignInAt: null,
        revokedAtMs: 0,
        addedBy: cleanAddedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await syncTeamCustomClaimsViaServer({
      email: normalized,
      role: params.role,
      revoked: false,
    });

    const expiryLabel = params.expiresDateStr?.trim()
      ? ` · expires ${params.expiresDateStr.trim()}`
      : '';
    const audit = await recordAuditLogEntry({
      action: 'team_invite',
      target: `${maskEmail(normalized)} as ${params.role}${expiryLabel}`,
    });

    return {
      member: {
        email: normalized,
        role: params.role,
        status: 'invited',
        expiresAt: expiresTimestamp ? expiresTimestamp.toDate() : null,
        lastSignInAt: null,
        revokedAtMs: 0,
        addedBy: cleanAddedBy,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      audit,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTeammateRole(params: {
  targetEmail: string;
  newRole: AdminRole;
  currentAdmins: AdminUserRecord[];
}): Promise<{ email: string; role: AdminRole; audit: AuditLogRecord | null }> {
  const normalized = params.targetEmail.trim().toLowerCase();
  const target = params.currentAdmins.find((a) => a.email === normalized);
  if (!target) {
    throw new Error('Teammate not found.');
  }
  if (normalized === BOOTSTRAPPED_ADMIN_EMAIL && params.newRole !== 'owner') {
    throw new Error('The primary owner cannot be demoted.');
  }
  if (auth.currentUser?.email?.toLowerCase() === normalized && params.newRole !== target.role) {
    throw new Error('You cannot change your own role.');
  }
  if (target.role === 'owner' && params.newRole !== 'owner') {
    const ownersCount = getActiveOwnersCount(params.currentAdmins);
    if (ownersCount <= 1) {
      throw new Error('Cannot demote the last remaining Owner.');
    }
  }

  const path = `admins/${normalized}`;
  try {
    await updateDoc(doc(db, 'admins', normalized), {
      role: params.newRole,
      updatedAt: serverTimestamp(),
    });

    if (target.status !== 'revoked') {
      await syncTeamCustomClaimsViaServer({
        email: normalized,
        role: params.newRole,
        revoked: false,
      });
    }

    const audit = await recordAuditLogEntry({
      action: 'team_role_change',
      target: `${maskEmail(normalized)}: ${target.role} -> ${params.newRole}`,
    });

    return { email: normalized, role: params.newRole, audit };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTeammateExpiry(params: {
  targetEmail: string;
  expiresDateStr: string | null;
}): Promise<{ email: string; expiresAt: Date | null; audit: AuditLogRecord | null }> {
  const normalized = params.targetEmail.trim().toLowerCase();
  if (normalized === BOOTSTRAPPED_ADMIN_EMAIL && params.expiresDateStr) {
    throw new Error('The primary owner cannot have an expiry date.');
  }

  const expiresTimestamp = params.expiresDateStr?.trim()
    ? toEndOfUtcDay(params.expiresDateStr.trim())
    : null;
  if (expiresTimestamp && expiresTimestamp.toMillis() <= Date.now()) {
    throw new Error('Expiry date must be in the future.');
  }

  const path = `admins/${normalized}`;
  try {
    await updateDoc(doc(db, 'admins', normalized), {
      expiresAt: expiresTimestamp,
      updatedAt: serverTimestamp(),
    });

    const audit = await recordAuditLogEntry({
      action: 'team_expiry_change',
      target: `${maskEmail(normalized)} · ${
        params.expiresDateStr?.trim() ? `expires ${params.expiresDateStr.trim()}` : 'expiry cleared'
      }`,
    });

    return {
      email: normalized,
      expiresAt: expiresTimestamp ? expiresTimestamp.toDate() : null,
      audit,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeTeammate(params: {
  targetEmail: string;
  currentAdmins: AdminUserRecord[];
}): Promise<{ email: string; revokedAtMs: number; audit: AuditLogRecord | null }> {
  const normalized = params.targetEmail.trim().toLowerCase();
  const target = params.currentAdmins.find((a) => a.email === normalized);

  if (normalized === BOOTSTRAPPED_ADMIN_EMAIL) {
    throw new Error('The primary owner cannot be revoked.');
  }
  if (auth.currentUser?.email?.toLowerCase() === normalized) {
    throw new Error('You cannot revoke your own active session.');
  }
  if (target?.role === 'owner' && getActiveOwnersCount(params.currentAdmins) <= 1) {
    throw new Error('Cannot revoke the last remaining Owner.');
  }

  const revokedAtMs = Date.now();
  const path = `admins/${normalized}`;
  try {
    await updateDoc(doc(db, 'admins', normalized), {
      status: 'revoked',
      revokedAtMs,
      updatedAt: serverTimestamp(),
    });

    await syncTeamCustomClaimsViaServer({
      email: normalized,
      role: null,
      revoked: true,
    });

    const audit = await recordAuditLogEntry({
      action: 'team_revoke',
      target: `${maskEmail(normalized)} signed out everywhere`,
    });

    return { email: normalized, revokedAtMs, audit };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeRevokedTeammate(
  email: string,
  currentAdmins: AdminUserRecord[]
): Promise<AuditLogRecord | null> {
  const normalized = email.trim().toLowerCase();
  const target = currentAdmins.find((a) => a.email === normalized);

  if (normalized === BOOTSTRAPPED_ADMIN_EMAIL) {
    throw new Error('The primary owner account cannot be removed.');
  }
  if (auth.currentUser?.email?.toLowerCase() === normalized) {
    throw new Error('You cannot remove your own active account.');
  }
  if (target?.role === 'owner' && getActiveOwnersCount(currentAdmins) <= 1) {
    throw new Error('Cannot remove the last remaining Owner.');
  }

  const path = `admins/${normalized}`;
  try {
    await deleteDoc(doc(db, 'admins', normalized));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  return recordAuditLogEntry({
    action: 'admin_change',
    target: `removed ${maskEmail(normalized)}`,
  });
}

export async function savePublicEventSettings(
  input: PublicEventSettings
): Promise<{ settings: PublicEventSettings; audit: AuditLogRecord | null }> {
  const sanitizedPartners: PartnerItem[] = [];
  for (const partner of input.partners.slice(0, 40)) {
    const name = partner.name.trim().slice(0, 120);
    if (!name) continue;
    const url = partner.url?.trim().slice(0, 300) ?? '';
    sanitizedPartners.push(url ? { name, url } : { name });
  }

  const payload: PublicEventSettings = {
    whatsappCommunityUrl: input.whatsappCommunityUrl.trim().slice(0, 500),
    dateLabel: input.dateLabel.trim().slice(0, 120),
    timeLabel: input.timeLabel.trim().slice(0, 120),
    datesConfirmed: Boolean(input.datesConfirmed),
    countdownTargetIso: input.countdownTargetIso.trim().slice(0, 64),
    partners: sanitizedPartners,
    registrationOpen: Boolean(input.registrationOpen),
  };

  try {
    await setDoc(doc(db, 'settings', 'public'), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    const audit = await recordAuditLogEntry({
      action: 'settings_change',
      target: `public settings (open=${payload.registrationOpen}, confirmed=${payload.datesConfirmed})`,
    });
    return { settings: payload, audit };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/public');
  }
}

export async function saveOperationsEventSettings(
  input: OperationsSettings
): Promise<{ settings: OperationsSettings; audit: AuditLogRecord | null }> {
  const emailCheck = validateEmail(input.replyToEmail);
  if (!emailCheck.valid) {
    throw new Error('Reply-to address must be a valid email.');
  }

  const payload: OperationsSettings = {
    senderName: input.senderName.trim().slice(0, 120),
    replyToEmail: emailCheck.normalized.slice(0, 254),
    dailyEmailCap: Math.max(0, Math.min(100000, Math.round(Number(input.dailyEmailCap) || 0))),
    sessionRevokedBeforeMs: input.sessionRevokedBeforeMs ?? 0,
  };

  try {
    await setDoc(doc(db, 'settings', 'operations'), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    const audit = await recordAuditLogEntry({
      action: 'settings_change',
      target: `sending account (${payload.senderName} · cap ${payload.dailyEmailCap})`,
    });
    return { settings: payload, audit };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/operations');
  }
}

export async function signOutEverywhere(currentOps: OperationsSettings): Promise<void> {
  const revokedAt = Date.now();
  try {
    await setDoc(doc(db, 'settings', 'operations'), {
      senderName: currentOps.senderName,
      replyToEmail: currentOps.replyToEmail,
      dailyEmailCap: currentOps.dailyEmailCap,
      sessionRevokedBeforeMs: revokedAt,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLogEntry({
      action: 'signout_everywhere',
      target: `all devices revoked`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/operations');
  }
  await signOutAdmin();
}
