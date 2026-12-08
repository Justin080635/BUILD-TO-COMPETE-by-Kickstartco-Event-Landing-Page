import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot, Timestamp } from 'firebase/firestore';
import {
  BarChart3,
  Clock,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  QrCode,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AdminChannelsTab } from '../components/admin/AdminChannelsTab';
import { AdminCheckInTab } from '../components/admin/AdminCheckInTab';
import { AdminEmailsTab } from '../components/admin/AdminEmailsTab';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminRegistrantsTab } from '../components/admin/AdminRegistrantsTab';
import { AdminSettingsTab } from '../components/admin/AdminSettingsTab';
import { SEO } from '../components/SEO';
import { eventConfig } from '../config/eventConfig';
import { auth, db } from '../lib/firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_OPERATIONS_SETTINGS,
  loadAdminDashboardData,
  normalizeRole,
  signInAdminWithGoogle,
  signOutAdmin,
  TEAM_ROLE_META,
  verifyAdminSessionWithServer,
  type AdminDashboardDataset,
  type AdminRegistration,
  type AdminRole,
  type AdminUserRecord,
  type AuditLogRecord,
  type ConfirmationResendRecord,
  type OperationsSettings,
} from '../services/adminService';
import {
  fetchEmailEngineStatus,
  loadEmailWorkspaceData,
  reconcileAndProcessDispatcherQueue,
  type EmailEngineStatus,
  type EmailWorkspaceDataset,
} from '../services/emailService';
import {
  DEFAULT_PUBLIC_SETTINGS,
  type PublicEventSettings,
} from '../contexts/EventSettingsContext';
import { computeAdminAnalytics } from '../utils/adminAnalytics';
import { maskEmail } from '../utils/piiMask';

type AdminTabId = 'overview' | 'channels' | 'registrants' | 'emails' | 'checkin' | 'settings';

const NAV_ITEMS: Array<{
  id: AdminTabId;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
  { id: 'channels', label: 'Channels', shortLabel: 'Channels', icon: BarChart3 },
  { id: 'registrants', label: 'Registrants', shortLabel: 'People', icon: Users },
  { id: 'emails', label: 'Emails', shortLabel: 'Emails', icon: Mail },
  { id: 'checkin', label: 'Check-in', shortLabel: 'Check-in', icon: QrCode },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const ROLE_ALLOWED_TABS: Record<AdminRole, AdminTabId[]> = {
  owner: ['overview', 'channels', 'registrants', 'emails', 'checkin', 'settings'],
  admin: ['overview', 'channels', 'registrants', 'emails', 'checkin', 'settings'],
  editor: ['registrants', 'emails'],
  checkin: ['checkin'],
  viewer: ['overview', 'channels'],
};

const MOBILE_GRID_COLS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
  6: 'grid-cols-6',
};

const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const SESSION_WARNING_AT_MS = 28 * 60 * 1000;
const FAILED_ATTEMPTS_STORAGE_KEY = 'btc_admin_failed_auth_v1';
const FAILED_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_CLIENT_FAILED_ATTEMPTS = 5;

interface FailedAuthStorage {
  timestamps: number[];
  blockedUntilMs: number;
}

function readFailedAuthStorage(): FailedAuthStorage {
  try {
    const raw = sessionStorage.getItem(FAILED_ATTEMPTS_STORAGE_KEY);
    if (!raw) return { timestamps: [], blockedUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<FailedAuthStorage>;
    const cutoff = Date.now() - FAILED_ATTEMPT_WINDOW_MS;
    const timestamps = Array.isArray(parsed.timestamps)
      ? parsed.timestamps.filter((t): t is number => typeof t === 'number' && t > cutoff)
      : [];
    const blockedUntilMs =
      typeof parsed.blockedUntilMs === 'number' && parsed.blockedUntilMs > Date.now()
        ? parsed.blockedUntilMs
        : 0;
    return { timestamps, blockedUntilMs };
  } catch {
    return { timestamps: [], blockedUntilMs: 0 };
  }
}

function recordClientFailedAuth(serverRetrySeconds?: number): number {
  const current = readFailedAuthStorage();
  const now = Date.now();
  const timestamps = [...current.timestamps, now];
  let blockedUntilMs = current.blockedUntilMs;

  if (typeof serverRetrySeconds === 'number' && serverRetrySeconds > 0) {
    blockedUntilMs = Math.max(blockedUntilMs, now + serverRetrySeconds * 1000);
  } else if (timestamps.length >= MAX_CLIENT_FAILED_ATTEMPTS) {
    blockedUntilMs = Math.max(blockedUntilMs, now + FAILED_ATTEMPT_WINDOW_MS);
  }

  try {
    sessionStorage.setItem(
      FAILED_ATTEMPTS_STORAGE_KEY,
      JSON.stringify({ timestamps, blockedUntilMs })
    );
  } catch {
    // Ignore storage failure
  }

  return blockedUntilMs > now ? Math.max(1, Math.ceil((blockedUntilMs - now) / 1000)) : 0;
}

function clearClientFailedAuth(): void {
  try {
    sessionStorage.removeItem(FAILED_ATTEMPTS_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function AdminPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authStatus, setAuthStatus] = useState<
    'checking' | 'signed_out' | 'unauthorized' | 'authorized'
  >('checking');
  const [adminRole, setAdminRole] = useState<AdminRole>('viewer');
  const [deniedReason, setDeniedReason] = useState<'denied' | 'revoked' | 'expired' | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(() => {
    const stored = readFailedAuthStorage();
    return stored.blockedUntilMs > Date.now()
      ? Math.max(1, Math.ceil((stored.blockedUntilMs - Date.now()) / 1000))
      : 0;
  });

  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [dataset, setDataset] = useState<AdminDashboardDataset | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);

  // Email engine & dispatcher state
  const [emailWorkspace, setEmailWorkspace] = useState<EmailWorkspaceDataset | null>(null);
  const [emailWorkspaceLoading, setEmailWorkspaceLoading] = useState(false);
  const [emailEngineStatus, setEmailEngineStatus] = useState<EmailEngineStatus>({
    mode: 'dispatcher',
    reason: null,
    gmailConnected: false,
    senderEmail: null,
  });
  const [dispatcherCountdownSeconds, setDispatcherCountdownSeconds] = useState(60);
  const [dispatcherBusy, setDispatcherBusy] = useState(false);
  const [lastDispatcherNote, setLastDispatcherNote] = useState<string | null>(null);

  // Inactivity timeout state
  const [lastActivityAt, setLastActivityAt] = useState<number>(() => Date.now());
  const lastActivityAtRef = useRef<number>(lastActivityAt);
  lastActivityAtRef.current = lastActivityAt;
  const [showTimeoutWarning, setShowTimeoutWarning] = useState(false);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);

  // Keeps neutral "Access denied" screen visible right after immediate server/live signOut
  const deniedLockRef = useRef(false);
  const liveExpiresAtMsRef = useRef<number | null>(null);
  const currentRoleRef = useRef<AdminRole>('viewer');
  currentRoleRef.current = adminRole;

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const stored = readFailedAuthStorage();
      if (stored.blockedUntilMs <= Date.now()) {
        setCooldownSeconds(0);
      } else {
        setCooldownSeconds(Math.max(1, Math.ceil((stored.blockedUntilMs - Date.now()) / 1000)));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const visibleNavItems = useMemo(() => {
    const allowed = ROLE_ALLOWED_TABS[adminRole];
    return NAV_ITEMS.filter((item) => allowed.includes(item.id));
  }, [adminRole]);

  // Keep activeTab strictly inside permitted tabs for the user's role
  useEffect(() => {
    const allowed = ROLE_ALLOWED_TABS[adminRole];
    if (!allowed.includes(activeTab)) {
      setActiveTab(allowed[0]);
    }
  }, [adminRole, activeTab]);

  // Auth listener & server-verified allowlist/role check
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAuthUser(null);
        setDataset(null);
        liveExpiresAtMsRef.current = null;
        if (deniedLockRef.current) {
          setAuthStatus('unauthorized');
        } else {
          setAuthStatus('signed_out');
        }
        return;
      }

      deniedLockRef.current = false;
      setDeniedReason(null);
      setAuthUser(user);
      setAuthStatus('checking');

      try {
        const verification = await verifyAdminSessionWithServer(user, {
          recordLoginEvent: true,
        });

        if (verification.authorized) {
          clearClientFailedAuth();
          setCooldownSeconds(0);
          const allowed = ROLE_ALLOWED_TABS[verification.role];
          setAdminRole(verification.role);
          setActiveTab((prev) => (allowed.includes(prev) ? prev : allowed[0]));
          setAuthStatus('authorized');
          const now = Date.now();
          lastActivityAtRef.current = now;
          setLastActivityAt(now);
          setSessionExpiredNotice(false);
        } else {
          const waitSec = recordClientFailedAuth();
          if (waitSec > 0) setCooldownSeconds(waitSec);
          deniedLockRef.current = true;
          setDeniedReason(
            verification.expiredSession
              ? 'expired'
              : verification.revokedSession
              ? 'revoked'
              : 'denied'
          );
          setAuthStatus('unauthorized');
          await signOutAdmin();
        }
      } catch (err) {
        const retrySec =
          typeof (err as { retryAfterSeconds?: unknown })?.retryAfterSeconds === 'number'
            ? (err as { retryAfterSeconds: number }).retryAfterSeconds
            : undefined;
        const waitSec = recordClientFailedAuth(retrySec);
        if (waitSec > 0) setCooldownSeconds(waitSec);
        deniedLockRef.current = true;
        setDeniedReason('denied');
        setAuthError(
          err instanceof Error ? err.message : 'Unable to verify organizer access.'
        );
        setAuthStatus('unauthorized');
        await signOutAdmin();
      }
    });

    return () => unsubscribe();
  }, []);

  const refreshData = useCallback(
    async (explicitRole?: AdminRole) => {
      if (authStatus !== 'authorized') return;
      const roleToLoad = explicitRole ?? currentRoleRef.current;
      setDataLoading(true);
      setDataError(null);
      try {
        const data = await loadAdminDashboardData(roleToLoad);

        // Enforce "Sign out everywhere" on already-open Owner tabs too
        if (roleToLoad === 'owner') {
          const revokedBeforeMs = data.operationsSettings.sessionRevokedBeforeMs ?? 0;
          const lastSignInMs = auth.currentUser?.metadata.lastSignInTime
            ? Date.parse(auth.currentUser.metadata.lastSignInTime)
            : 0;
          if (revokedBeforeMs > 0 && lastSignInMs > 0 && lastSignInMs + 999 < revokedBeforeMs) {
            deniedLockRef.current = true;
            setDeniedReason('revoked');
            setAuthStatus('unauthorized');
            await signOutAdmin();
            return;
          }
        }

        setDataset(data);
        setLastRefreshedAt(new Date());
      } catch (err) {
        setDataError(err instanceof Error ? err.message : 'Could not load dashboard data.');
      } finally {
        setDataLoading(false);
      }
    },
    [authStatus]
  );

  const refreshEmailWorkspace = useCallback(async () => {
    const roleToLoad = currentRoleRef.current;
    if (roleToLoad !== 'owner' && roleToLoad !== 'admin' && roleToLoad !== 'editor') return;
    setEmailWorkspaceLoading(true);
    try {
      const [ws, status] = await Promise.all([
        loadEmailWorkspaceData(),
        fetchEmailEngineStatus(),
      ]);
      setEmailWorkspace(ws);
      setEmailEngineStatus(status);
    } catch {
      // Non-blocking
    } finally {
      setEmailWorkspaceLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authStatus === 'authorized') {
      void refreshData(adminRole);
      if (adminRole === 'owner' || adminRole === 'admin' || adminRole === 'editor') {
        void refreshEmailWorkspace();
      }
    }
  }, [authStatus, adminRole, refreshData, refreshEmailWorkspace]);

  const runDispatcherTick = useCallback(async () => {
    if (
      authStatus !== 'authorized' ||
      !dataset ||
      !emailWorkspace ||
      !emailEngineStatus.gmailConnected ||
      emailEngineStatus.mode !== 'dispatcher' ||
      dispatcherBusy
    ) {
      return;
    }

    setDispatcherBusy(true);
    try {
      const summary = await reconcileAndProcessDispatcherQueue({
        registrations: dataset.registrations,
        templates: emailWorkspace.templates,
        sequences: emailWorkspace.sequences,
        queueItems: emailWorkspace.queueItems,
        emailLogs: dataset.emailLogs,
        publicSettings: dataset.publicSettings,
        operationsSettings: dataset.operationsSettings,
      });

      const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      if (summary.sent > 0 || summary.failed > 0 || summary.enrolled > 0) {
        setLastDispatcherNote(
          `${ts}: ${summary.sent} sent, ${summary.enrolled} enrolled${
            summary.failed > 0 ? `, ${summary.failed} failed` : ''
          }`
        );
        await Promise.all([refreshData(), refreshEmailWorkspace()]);
      } else {
        setLastDispatcherNote(`Checked ${ts} · idle`);
      }
    } catch {
      // Non-fatal dispatcher tick error
    } finally {
      setDispatcherBusy(false);
      setDispatcherCountdownSeconds(60);
    }
  }, [
    authStatus,
    dataset,
    emailWorkspace,
    emailEngineStatus,
    dispatcherBusy,
    refreshData,
    refreshEmailWorkspace,
  ]);

  const runDispatcherTickRef = useRef(runDispatcherTick);
  runDispatcherTickRef.current = runDispatcherTick;

  useEffect(() => {
    if (
      authStatus !== 'authorized' ||
      emailEngineStatus.mode !== 'dispatcher' ||
      (adminRole !== 'owner' && adminRole !== 'admin' && adminRole !== 'editor')
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setDispatcherCountdownSeconds((prev) => {
        if (prev <= 1) {
          void runDispatcherTickRef.current();
          return 60;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [authStatus, adminRole, emailEngineStatus.mode]);

  // Real-time watcher on /admins/{selfEmail}: revoking or expiring signs teammate out everywhere immediately
  useEffect(() => {
    if (authStatus !== 'authorized' || !authUser?.email) return;
    const selfEmail = authUser.email.trim().toLowerCase();
    const selfDocRef = doc(db, 'admins', selfEmail);

    const unsubscribe = onSnapshot(
      selfDocRef,
      (snap) => {
        if (!snap.exists()) {
          if (selfEmail !== BOOTSTRAPPED_ADMIN_EMAIL) {
            deniedLockRef.current = true;
            setDeniedReason('revoked');
            setAuthStatus('unauthorized');
            void signOutAdmin();
          }
          return;
        }

        const data = snap.data();
        const status = String(data.status ?? 'active');
        const revokedAtMs = typeof data.revokedAtMs === 'number' ? data.revokedAtMs : 0;
        const lastSignInMs = authUser.metadata.lastSignInTime
          ? Date.parse(authUser.metadata.lastSignInTime)
          : 0;
        const expiresTs = data.expiresAt instanceof Timestamp ? data.expiresAt : null;
        const expiresAtMs = expiresTs ? expiresTs.toMillis() : null;
        liveExpiresAtMsRef.current = expiresAtMs;

        if (status === 'revoked' || (revokedAtMs > 0 && lastSignInMs > 0 && lastSignInMs < revokedAtMs)) {
          deniedLockRef.current = true;
          setDeniedReason('revoked');
          setAuthStatus('unauthorized');
          void signOutAdmin();
          return;
        }

        if (expiresAtMs !== null && expiresAtMs <= Date.now()) {
          deniedLockRef.current = true;
          setDeniedReason('expired');
          setAuthStatus('unauthorized');
          void signOutAdmin();
          return;
        }

        const nextRole = normalizeRole(data.role);
        if (nextRole !== currentRoleRef.current) {
          setAdminRole(nextRole);
        }
      },
      () => {
        // Ignore transient permission errors after sign-out
      }
    );

    return () => unsubscribe();
  }, [authStatus, authUser]);

  // Idle session timeout & live expiry tracker (enforced across tab sleep/visibility changes)
  useEffect(() => {
    if (authStatus !== 'authorized') return;

    const expireSession = () => {
      setShowTimeoutWarning(false);
      setSessionExpiredNotice(true);
      deniedLockRef.current = false;
      void signOutAdmin();
      if (location.pathname !== '/admin') {
        void navigate('/admin', { replace: true });
      }
    };

    const checkSessionFreshness = (): boolean => {
      if (liveExpiresAtMsRef.current !== null && Date.now() >= liveExpiresAtMsRef.current) {
        deniedLockRef.current = true;
        setDeniedReason('expired');
        setAuthStatus('unauthorized');
        void signOutAdmin();
        return false;
      }

      const idleMs = Date.now() - lastActivityAtRef.current;
      if (idleMs >= SESSION_IDLE_TIMEOUT_MS) {
        expireSession();
        return false;
      }

      if (idleMs >= SESSION_WARNING_AT_MS) {
        setShowTimeoutWarning(true);
      }
      return true;
    };

    const bumpActivity = () => {
      if (!checkSessionFreshness()) return;
      const now = Date.now();
      lastActivityAtRef.current = now;
      setLastActivityAt(now);
      setShowTimeoutWarning(false);
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkSessionFreshness();
      }
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll'];
    for (const ev of events) {
      window.addEventListener(ev, bumpActivity, { passive: true });
    }
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    const intervalId = window.setInterval(() => {
      checkSessionFreshness();
    }, 15000);

    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, bumpActivity);
      }
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [authStatus, location.pathname, navigate]);

  const analytics = useMemo(() => {
    return computeAdminAnalytics({
      registrations: dataset?.registrations ?? [],
      channelMetrics: dataset?.channelMetrics ?? [],
      funnelEvents: dataset?.funnelEvents ?? [],
      emailLogs: dataset?.emailLogs ?? [],
      targetRegistrations: 500,
    });
  }, [dataset]);

  const handleGoogleSignIn = async () => {
    if (signingIn || cooldownSeconds > 0) return;
    setSigningIn(true);
    setAuthError(null);
    setSessionExpiredNotice(false);
    deniedLockRef.current = false;
    setDeniedReason(null);
    try {
      await signInAdminWithGoogle();
    } catch (err) {
      const firebaseCode =
        typeof (err as { code?: unknown })?.code === 'string'
          ? (err as { code: string }).code
          : '';
      if (
        firebaseCode === 'auth/popup-closed-by-user' ||
        firebaseCode === 'auth/cancelled-popup-request'
      ) {
        setAuthError('Google sign-in popup was closed before completing.');
      } else if (firebaseCode === 'auth/popup-blocked') {
        setAuthError('Browser blocked the Google sign-in popup. Allow popups and try again.');
      } else if (firebaseCode === 'auth/unauthorized-domain') {
        setAuthError(
          'This preview domain is not listed under Firebase Authentication Authorized Domains.'
        );
      } else {
        const waitSec = recordClientFailedAuth();
        if (waitSec > 0) setCooldownSeconds(waitSec);
        setAuthError(
          err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setShowTimeoutWarning(false);
    deniedLockRef.current = false;
    setDeniedReason(null);
    await signOutAdmin();
    if (location.pathname !== '/admin') {
      void navigate('/admin', { replace: true });
    }
  };

  const handleTryAnotherAccount = () => {
    if (cooldownSeconds > 0) return;
    deniedLockRef.current = false;
    setDeniedReason(null);
    setAuthError(null);
    setAuthStatus('signed_out');
  };

  // Local optimistic state updates after mutations
  const handleUpdateLocalRegistration = (updated: AdminRegistration) => {
    setDataset((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        registrations: prev.registrations.map((r) => (r.id === updated.id ? updated : r)),
      };
    });
  };

  const handleRemoveLocalRegistration = (registrationId: string) => {
    setDataset((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        registrations: prev.registrations.filter((r) => r.id !== registrationId),
      };
    });
  };

  const handleAddLocalResend = (resend: ConfirmationResendRecord) => {
    setDataset((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        resends: [resend, ...prev.resends],
      };
    });
  };

  const handlePublicSettingsSaved = (saved: PublicEventSettings) => {
    setDataset((prev) => (prev ? { ...prev, publicSettings: saved } : prev));
  };

  const handleOperationsSettingsSaved = (saved: OperationsSettings) => {
    setDataset((prev) => (prev ? { ...prev, operationsSettings: saved } : prev));
  };

  const handleTeammateUpserted = (member: AdminUserRecord) => {
    setDataset((prev) => {
      if (!prev) return prev;
      const exists = prev.admins.some((a) => a.email === member.email);
      const nextAdmins = exists
        ? prev.admins.map((a) => (a.email === member.email ? member : a))
        : [...prev.admins, member];
      return {
        ...prev,
        admins: nextAdmins,
      };
    });
  };

  const handleTeammateUpdated = (email: string, patch: Partial<AdminUserRecord>) => {
    const target = email.toLowerCase();
    setDataset((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        admins: prev.admins.map((a) => (a.email === target ? { ...a, ...patch } : a)),
      };
    });
  };

  const handleTeammateDeleted = (email: string) => {
    const target = email.toLowerCase();
    setDataset((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        admins: prev.admins.filter((a) => a.email !== target),
      };
    });
  };

  const handleAuditLogAdded = (entry: AuditLogRecord) => {
    setDataset((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        auditLogs: [entry, ...prev.auditLogs],
      };
    });
  };

  // 1. Checking Auth
  const adminSeo = (
    <SEO
      title={`Admin Console | ${eventConfig.brand.eventName}`}
      description={`Organizer console for ${eventConfig.brand.eventName}.`}
      path="/admin"
      noindex
    />
  );

  if (authStatus === 'checking') {
    return (
      <>
        {adminSeo}
        <div className="flex min-h-screen items-center justify-center bg-[#0A0A0F] px-4 text-white">
          <div className="text-center">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#8B5CF6]" aria-hidden="true" />
            <p className="mt-3 text-sm text-white/65">Verifying organizer access...</p>
          </div>
        </div>
      </>
    );
  }

  // 2. Signed Out Gate (Google Sign-In only)
  if (authStatus === 'signed_out') {
    return (
      <>
        {adminSeo}
        <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0A0A0F] px-4 text-white">
        <div
          aria-hidden="true"
          className="dot-grid-bg pointer-events-none absolute inset-0 opacity-45 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]"
        />
        <div className="relative z-10 w-full max-w-md rounded-[28px] border border-[#8B5CF6]/35 bg-[#12121B] p-7 text-center shadow-[0_24px_80px_rgba(91,33,182,0.28)] sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#A78BFA]">
            {eventConfig.brand.host} · Organizer Console
          </p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white">
            {eventConfig.brand.eventName}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-white/70">
            Authorized team Google sign-in only.
          </p>

          {sessionExpiredNotice && (
            <div className="mt-4 rounded-xl border border-[#8B5CF6]/40 bg-[#5B21B6]/20 px-3.5 py-2.5 text-xs text-[#DDD6FE]">
              Your session ended after 30 minutes of inactivity. Sign in again to continue.
            </div>
          )}

          {cooldownSeconds > 0 && (
            <div className="mt-4 rounded-xl border border-red-400/30 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200">
              Too many failed sign-in attempts. Wait {cooldownSeconds}s before trying again.
            </div>
          )}

          {authError && cooldownSeconds <= 0 && (
            <div className="mt-4 rounded-xl border border-red-400/30 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn || cooldownSeconds > 0}
            onClick={handleGoogleSignIn}
            className="cta-glow mt-7 inline-flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#C4B5FD]/45 bg-gradient-to-b from-[#9F7AEA] via-[#7C3AED] to-[#5B21B6] px-6 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {signingIn ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Verifying...</span>
              </>
            ) : cooldownSeconds > 0 ? (
              <span>Wait {cooldownSeconds}s</span>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Sign in with Google</span>
              </>
            )}
          </button>
        </div>
        </div>
      </>
    );
  }

  // 3. Neutral Access Denied / Revoked / Expired Screen (after immediate sign-out)
  if (authStatus === 'unauthorized') {
    const title =
      deniedReason === 'revoked'
        ? 'Access revoked'
        : deniedReason === 'expired'
        ? 'Access expired'
        : 'Access denied';
    const message =
      deniedReason === 'revoked'
        ? 'Your organizer access was revoked or signed out by an Owner.'
        : deniedReason === 'expired'
        ? 'Your scheduled team access window has ended. Ask an Owner to extend it.'
        : 'You do not have permission to access this page.';

    return (
      <>
        {adminSeo}
        <div className="flex min-h-screen items-center justify-center bg-[#0A0A0F] px-4 text-white">
        <div className="w-full max-w-md rounded-[28px] border border-white/15 bg-[#12121B] p-7 text-center sm:p-9">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#5B21B6]/30 text-[#A78BFA]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-white">{title}</h1>
          <p className="mt-2.5 text-sm leading-relaxed text-white/70">{message}</p>

          {cooldownSeconds > 0 ? (
            <p className="mt-3 rounded-xl border border-red-400/30 bg-red-950/30 px-3 py-2 text-xs text-red-200">
              Too many failed sign-in attempts. Wait {cooldownSeconds}s before trying again.
            </p>
          ) : (
            authError && (
              <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/60">
                {authError}
              </p>
            )
          )}

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              disabled={cooldownSeconds > 0}
              onClick={handleTryAnotherAccount}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-white px-5 text-xs font-semibold text-[#0A0A0F] hover:bg-[#F5F3FF] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>
                {cooldownSeconds > 0
                  ? `Wait ${cooldownSeconds}s`
                  : 'Try another Google account'}
              </span>
            </button>
            <Link
              to="/"
              className="inline-flex min-h-[42px] items-center justify-center text-xs font-medium text-white/60 hover:text-white"
            >
              Return to site
            </Link>
          </div>
        </div>
        </div>
      </>
    );
  }

  // 4. Authorized Admin Console
  const currentTabMeta =
    visibleNavItems.find((t) => t.id === activeTab) ?? visibleNavItems[0];
  const roleLabel = TEAM_ROLE_META[adminRole].label;
  const mobileGridClass = MOBILE_GRID_COLS[visibleNavItems.length] ?? 'grid-cols-6';

  return (
    <>
      {adminSeo}
      <div className="min-h-screen bg-[#0A0A0F] text-white">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-white/10 lg:bg-[#0D0D15]">
        <div className="border-b border-white/10 px-6 py-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#A78BFA]">
            {eventConfig.brand.host}
          </p>
          <p className="mt-1 font-display text-lg font-extrabold tracking-tight text-white">
            {eventConfig.brand.eventName}
          </p>
          {adminRole !== 'editor' && adminRole !== 'checkin' && (
            <p className="mt-1 font-mono text-xs text-white/50 tabular-nums">
              {analytics.totalRegistrations} / {analytics.targetRegistrations} seats
            </p>
          )}
        </div>

        <nav aria-label="Admin navigation" className="flex-1 space-y-1 px-3 py-4">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#5B21B6] text-white shadow-[0_0_20px_rgba(91,33,182,0.45)]'
                    : 'text-white/65 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-white/10 px-4 py-4">
          <div className="min-w-0 px-1">
            <p className="truncate font-mono text-xs text-white/75">
              {authUser?.email ? maskEmail(authUser.email) : ''}
            </p>
            <p className="text-[11px] text-white/45">
              {roleLabel} · 30m idle timeout
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-xl border border-white/12 bg-white/[0.03] text-xs font-medium text-white/75 hover:text-white"
            >
              Public site
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10"
            >
              <LogOut className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Top Bar (Mobile + Desktop context header) */}
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A0A0F]/92 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#A78BFA] lg:hidden">
                {eventConfig.brand.eventName} · {roleLabel}
              </p>
              <h1 className="truncate font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
                {currentTabMeta.label}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              {lastRefreshedAt && (
                <span className="hidden font-mono text-[11px] text-white/45 sm:inline">
                  Updated{' '}
                  {lastRefreshedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}

              <button
                type="button"
                disabled={dataLoading}
                onClick={() => void refreshData()}
                aria-label="Refresh admin data"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-[#A78BFA] ${dataLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10 lg:hidden"
              >
                <LogOut className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Idle Timeout Warning Banner */}
        {showTimeoutWarning && (
          <div className="border-b border-[#8B5CF6]/45 bg-[#5B21B6]/35 px-4 py-2.5 text-xs text-white sm:px-6">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#DDD6FE]" aria-hidden="true" />
                Session expiring soon due to inactivity.
              </span>
              <button
                type="button"
                onClick={() => {
                  const now = Date.now();
                  lastActivityAtRef.current = now;
                  setLastActivityAt(now);
                  setShowTimeoutWarning(false);
                }}
                className="rounded-lg bg-white px-3 py-1 font-semibold text-[#0A0A0F]"
              >
                Stay signed in
              </button>
            </div>
          </div>
        )}

        {/* Load Error Banner */}
        {dataError && (
          <div className="mx-auto mt-4 w-full max-w-7xl px-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-400/35 bg-red-950/35 px-4 py-3 text-xs text-red-100">
              <span>{dataError}</span>
              <button
                type="button"
                onClick={() => void refreshData()}
                className="rounded-lg bg-white/15 px-3 py-1 font-semibold text-white"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {/* Tab Canvas */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 pb-28 sm:px-6 sm:py-6 lg:pb-10">
          {activeTab === 'overview' && ROLE_ALLOWED_TABS[adminRole].includes('overview') && (
            <AdminOverviewTab
              analytics={analytics}
              registrations={dataset?.registrations ?? []}
              loading={dataLoading && !dataset}
            />
          )}

          {activeTab === 'channels' && ROLE_ALLOWED_TABS[adminRole].includes('channels') && (
            <AdminChannelsTab
              analytics={analytics}
              partners={dataset?.publicSettings.partners ?? eventConfig.partners}
              loading={dataLoading && !dataset}
              currentRole={adminRole}
            />
          )}

          {activeTab === 'registrants' && ROLE_ALLOWED_TABS[adminRole].includes('registrants') && (
            <AdminRegistrantsTab
              registrations={dataset?.registrations ?? []}
              emailLogs={dataset?.emailLogs ?? []}
              resends={dataset?.resends ?? []}
              loading={dataLoading && !dataset}
              currentRole={adminRole}
              onUpdateLocalRegistration={handleUpdateLocalRegistration}
              onRemoveLocalRegistration={handleRemoveLocalRegistration}
              onAddLocalResend={handleAddLocalResend}
              onAuditLogAdded={handleAuditLogAdded}
            />
          )}

          {activeTab === 'emails' && ROLE_ALLOWED_TABS[adminRole].includes('emails') && (
            <AdminEmailsTab
              currentRole={adminRole}
              currentUserEmail={authUser?.email ?? ''}
              registrations={dataset?.registrations ?? []}
              emailLogs={dataset?.emailLogs ?? []}
              publicSettings={dataset?.publicSettings ?? DEFAULT_PUBLIC_SETTINGS}
              operationsSettings={dataset?.operationsSettings ?? DEFAULT_OPERATIONS_SETTINGS}
              workspace={emailWorkspace}
              workspaceLoading={emailWorkspaceLoading}
              engineStatus={emailEngineStatus}
              dispatcherCountdownSeconds={dispatcherCountdownSeconds}
              dispatcherBusy={dispatcherBusy}
              lastDispatcherNote={lastDispatcherNote}
              onRunDispatcherNow={runDispatcherTick}
              onRefreshWorkspace={async () => {
                await Promise.all([refreshData(), refreshEmailWorkspace()]);
              }}
              onUpdateLocalRegistration={handleUpdateLocalRegistration}
            />
          )}

          {activeTab === 'checkin' && ROLE_ALLOWED_TABS[adminRole].includes('checkin') && (
            <AdminCheckInTab
              registrations={dataset?.registrations ?? []}
              onUpdateLocalRegistration={handleUpdateLocalRegistration}
            />
          )}

          {activeTab === 'settings' &&
            ROLE_ALLOWED_TABS[adminRole].includes('settings') &&
            (dataLoading && !dataset ? (
              <div className="space-y-4">
                <div className="h-72 animate-pulse rounded-2xl border border-white/10 bg-[#12121B]" />
                <div className="h-44 animate-pulse rounded-2xl border border-white/10 bg-[#12121B]" />
              </div>
            ) : (
              <AdminSettingsTab
                publicSettings={dataset?.publicSettings ?? DEFAULT_PUBLIC_SETTINGS}
                operationsSettings={dataset?.operationsSettings ?? DEFAULT_OPERATIONS_SETTINGS}
                admins={dataset?.admins ?? []}
                auditLogs={dataset?.auditLogs ?? []}
                currentUserEmail={authUser?.email ?? ''}
                currentRole={adminRole}
                onPublicSettingsSaved={handlePublicSettingsSaved}
                onOperationsSettingsSaved={handleOperationsSettingsSaved}
                onTeammateUpserted={handleTeammateUpserted}
                onTeammateUpdated={handleTeammateUpdated}
                onTeammateDeleted={handleTeammateDeleted}
                onAuditLogAdded={handleAuditLogAdded}
              />
            ))}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile admin navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/12 bg-[#0D0D15]/95 backdrop-blur-md lg:hidden"
      >
        <div className={`grid ${mobileGridClass}`}>
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-semibold transition-colors ${
                  active ? 'text-[#A78BFA]' : 'text-white/55 hover:text-white/85'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="truncate">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
      </div>
    </>
  );
}
