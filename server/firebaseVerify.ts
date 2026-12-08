import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAppCheck } from 'firebase-admin/app-check';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type AdminRole = 'owner' | 'admin' | 'editor' | 'checkin' | 'viewer';
export type TeamMemberStatus = 'invited' | 'active' | 'revoked';

export interface VerifiedAdminContext {
  uid: string;
  email: string;
  role: AdminRole;
  status: TeamMemberStatus;
  expiresAtMs: number | null;
  revokedAtMs: number;
  authTime: number;
  authSource: 'custom_claim' | 'env_allowlist' | 'firestore_admins' | 'bootstrapped_owner';
}

interface FirestoreAdminDocLookup {
  exists: boolean;
  role: AdminRole | null;
  status: TeamMemberStatus;
  expiresAtMs: number | null;
  revokedAtMs: number;
}

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
const firebaseConfig: FirebaseAppletConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(adminApp);
const adminAppCheck = getAppCheck(adminApp);

const VALID_ROLES = new Set<AdminRole>(['owner', 'admin', 'editor', 'checkin', 'viewer']);

function getEnvAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS ?? '';
  return raw
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.includes('@'));
}

async function lookupFirestoreAdminDocWithCallerToken(
  email: string,
  idToken: string
): Promise<FirestoreAdminDocLookup | null> {
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(email)}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (response.status === 404) {
      return {
        exists: false,
        role: null,
        status: 'invited',
        expiresAtMs: null,
        revokedAtMs: 0,
      };
    }

    if (!response.ok) return null;

    const payload = (await response.json()) as {
      fields?: {
        role?: { stringValue?: string };
        status?: { stringValue?: string };
        expiresAt?: { timestampValue?: string; nullValue?: unknown };
        revokedAtMs?: { integerValue?: string };
      };
    };

    const rawRole = payload.fields?.role?.stringValue as AdminRole | undefined;
    const role = rawRole && VALID_ROLES.has(rawRole) ? rawRole : 'admin';

    const rawStatus = payload.fields?.status?.stringValue;
    const status: TeamMemberStatus =
      rawStatus === 'invited' || rawStatus === 'revoked' ? rawStatus : 'active';

    const rawExpires = payload.fields?.expiresAt?.timestampValue;
    const parsedExpires = rawExpires ? Date.parse(rawExpires) : NaN;
    const expiresAtMs = Number.isFinite(parsedExpires) ? parsedExpires : null;

    const rawRevokedMs = Number(payload.fields?.revokedAtMs?.integerValue ?? 0);
    const revokedAtMs = Number.isFinite(rawRevokedMs) && rawRevokedMs > 0 ? rawRevokedMs : 0;

    return {
      exists: true,
      role,
      status,
      expiresAtMs,
      revokedAtMs,
    };
  } catch {
    return null;
  }
}

export async function syncCustomClaimsIfEnabled(params: {
  email: string;
  role: AdminRole | null;
  revoked?: boolean;
}): Promise<{ synced: boolean; mode: 'custom_claims' | 'firestore_rules' }> {
  if (process.env.ENABLE_FIREBASE_CUSTOM_CLAIMS !== 'true') {
    return { synced: false, mode: 'firestore_rules' };
  }

  try {
    const userRecord = await adminAuth.getUserByEmail(params.email.trim().toLowerCase());
    if (params.revoked || !params.role) {
      await adminAuth.setCustomUserClaims(userRecord.uid, { admin: false, role: null });
      await adminAuth.revokeRefreshTokens(userRecord.uid);
    } else {
      await adminAuth.setCustomUserClaims(userRecord.uid, {
        admin: true,
        role: params.role,
      });
    }
    return { synced: true, mode: 'custom_claims' };
  } catch {
    return { synced: false, mode: 'firestore_rules' };
  }
}

export async function verifyAdminRequest(
  req: Request,
  options?: { allowedRoles?: AdminRole[]; maxAuthAgeSeconds?: number }
): Promise<
  | { ok: true; admin: VerifiedAdminContext; decoded: DecodedIdToken }
  | { ok: false; status: number; code: string; message: string; email?: string }
> {
  const authHeader = String(req.headers.authorization ?? '');
  if (!authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Missing bearer authentication token.',
    };
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Empty authentication token.',
    };
  }

  let decoded: DecodedIdToken;
  try {
    // IAM-free cryptographic verification (works on Starter Tier and standard projects alike)
    decoded = await adminAuth.verifyIdToken(idToken);
  } catch (err) {
    const errCode =
      typeof (err as { code?: unknown })?.code === 'string'
        ? (err as { code: string }).code
        : '';
    const isExpiredToken = errCode === 'auth/id-token-expired';
    return {
      ok: false,
      status: 401,
      code: isExpiredToken ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
      message: isExpiredToken
        ? 'Your Google session token expired. Please sign in again.'
        : 'Authentication token is invalid or expired.',
    };
  }

  const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
  if (!email || decoded.email_verified !== true) {
    return {
      ok: false,
      status: 403,
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Verified Google account email is required.',
    };
  }

  const authTime = typeof decoded.auth_time === 'number' ? decoded.auth_time : 0;
  if (options?.maxAuthAgeSeconds) {
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec - authTime > options.maxAuthAgeSeconds) {
      return {
        ok: false,
        status: 401,
        code: 'REAUTH_REQUIRED',
        message: 'Please re-authenticate with Google before performing this sensitive action.',
        email,
      };
    }
  }

  const BOOTSTRAPPED_PRIMARY_OWNER = 'kickstartcong@gmail.com';
  const envAdmins = getEnvAdminEmails();
  const isPrimaryEnvOrBootstrapOwner =
    envAdmins.includes(email) || email === BOOTSTRAPPED_PRIMARY_OWNER;

  const firestoreDoc = await lookupFirestoreAdminDocWithCallerToken(email, idToken);

  // Enforce immediate revocation & expiry even when custom claims are present
  if (firestoreDoc?.exists && !isPrimaryEnvOrBootstrapOwner) {
    if (firestoreDoc.status === 'revoked') {
      return {
        ok: false,
        status: 403,
        code: 'ACCESS_REVOKED',
        message: 'Your team access has been revoked.',
        email,
      };
    }
    if (firestoreDoc.expiresAtMs !== null && firestoreDoc.expiresAtMs <= Date.now()) {
      return {
        ok: false,
        status: 403,
        code: 'ACCESS_EXPIRED',
        message: 'Your team access has expired.',
        email,
      };
    }
    if (firestoreDoc.revokedAtMs > 0 && authTime * 1000 < firestoreDoc.revokedAtMs) {
      return {
        ok: false,
        status: 403,
        code: 'SESSION_REVOKED',
        message: 'Your session was revoked. Please sign in again.',
        email,
      };
    }
  }

  let resolvedRole: AdminRole | null = null;
  let authSource: VerifiedAdminContext['authSource'] = 'firestore_admins';

  // 1. Firebase Custom Claims (authoritative when upgraded and synced)
  if (decoded.admin === true) {
    const claimRole =
      typeof decoded.role === 'string' && VALID_ROLES.has(decoded.role as AdminRole)
        ? (decoded.role as AdminRole)
        : 'owner';
    // Prefer Firestore role if Firestore doc explicitly changed role while 1h token is still cached
    resolvedRole = firestoreDoc?.exists && firestoreDoc.role ? firestoreDoc.role : claimRole;
    authSource = 'custom_claim';
  }

  // 2. Server ADMIN_EMAILS allowlist
  if (!resolvedRole && envAdmins.includes(email)) {
    resolvedRole = 'owner';
    authSource = 'env_allowlist';
  }

  // 3. Firestore /admins/{email} doc verified with caller token (zero IAM needed)
  if (!resolvedRole && firestoreDoc?.exists && firestoreDoc.role) {
    resolvedRole = firestoreDoc.role;
    authSource = 'firestore_admins';
  }

  // 4. Bootstrapped primary owner (aligned with firestore.rules isBootstrappedAdmin())
  if (!resolvedRole && email === BOOTSTRAPPED_PRIMARY_OWNER) {
    resolvedRole = 'owner';
    authSource = 'bootstrapped_owner';
  }

  if (!resolvedRole) {
    return {
      ok: false,
      status: 403,
      code: 'ACCESS_DENIED',
      message: 'Access denied.',
      email,
    };
  }

  if (options?.allowedRoles && !options.allowedRoles.includes(resolvedRole)) {
    return {
      ok: false,
      status: 403,
      code: 'INSUFFICIENT_ROLE',
      message: 'Your role does not permit this action.',
      email,
    };
  }

  return {
    ok: true,
    admin: {
      uid: decoded.uid,
      email,
      role: resolvedRole,
      status: firestoreDoc?.exists ? firestoreDoc.status : 'active',
      expiresAtMs: firestoreDoc?.expiresAtMs ?? null,
      revokedAtMs: firestoreDoc?.revokedAtMs ?? 0,
      authTime,
      authSource,
    },
    decoded,
  };
}

export function requireAdminMiddleware(options?: {
  allowedRoles?: AdminRole[];
  maxAuthAgeSeconds?: number;
}) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const result = await verifyAdminRequest(req, options);
    if (!result.ok) {
      res.status(result.status).json({
        error: result.message,
        code: result.code,
      });
      return;
    }

    (req as Request & { adminContext?: VerifiedAdminContext }).adminContext = result.admin;
    next();
  };
}

export async function verifyAppCheckMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const enforce = process.env.FIREBASE_APP_CHECK_ENFORCE === 'true';
  const token = String(req.headers['x-firebase-appcheck'] ?? '').trim();

  if (!token) {
    if (enforce) {
      res.status(401).json({
        error: 'App Check verification required.',
        code: 'APP_CHECK_MISSING',
      });
      return;
    }
    next();
    return;
  }

  try {
    await adminAppCheck.verifyToken(token);
    next();
  } catch {
    res.status(401).json({
      error: 'Invalid App Check token.',
      code: 'APP_CHECK_INVALID',
    });
  }
}
