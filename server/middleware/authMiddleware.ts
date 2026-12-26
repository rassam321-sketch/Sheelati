import express from 'express';
import fs from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';

export type ServerRole = 'user' | 'editor' | 'admin' | 'super_admin';

export interface VerifiedAuthContext {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: ServerRole;
  authTime?: number;
  rawToken: string;
  claims: Record<string, unknown>;
}

declare global {
  namespace Express {
    interface Request {
      auth?: VerifiedAuthContext;
    }
  }
}

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf8');
  return JSON.parse(raw) as FirebaseAppletConfig;
}

const firebaseConfig = loadFirebaseAppletConfig();

if (!firebaseConfig.projectId || firebaseConfig.projectId === 'remixed-project-id') {
  throw new Error('FIREBASE_NOT_CONFIGURED: firebase-applet-config.json has missing or placeholder projectId.');
}

// Guarded singleton initialization using only projectId (works on any Firebase project for verifyIdToken)
export const firebaseAdminApp =
  getApps().length > 0
    ? getApp()
    : initializeApp({
        projectId: firebaseConfig.projectId,
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket,
      });

export const firebaseAdminAuth = getAuth(firebaseAdminApp);

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';
export const FIREBASE_STORAGE_BUCKET =
  process.env.FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket || '';

// Server-controlled bootstrap super-admin identifier (never based on generic @gmail.com domain!)
const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = (
  process.env.SUPER_ADMIN_EMAIL || 'rassam321@gmail.com'
)
  .toLowerCase()
  .trim();

const EXPLICIT_SUPER_ADMIN_UIDS = new Set(
  (process.env.SUPER_ADMIN_UIDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

function emailToDocId(email: string): string {
  return email.toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
}

// Optional dependency-injection seam strictly restricted to automated security test runs
type TokenVerifierFn = (token: string, checkRevoked?: boolean) => Promise<DecodedIdToken>;
type RoleLookupFn = (decoded: DecodedIdToken, rawToken: string) => Promise<ServerRole>;

let customTestTokenVerifier: TokenVerifierFn | null = null;
let customTestRoleLookup: RoleLookupFn | null = null;

export function __configureAuthTestHooks(hooks: {
  verifyToken?: TokenVerifierFn | null;
  resolveRole?: RoleLookupFn | null;
}) {
  if (process.env.SHEELATI_AUTH_TEST_MODE !== '1') {
    throw new Error('AUTH_TEST_HOOKS_DISABLED_IN_PRODUCTION');
  }
  customTestTokenVerifier = hooks.verifyToken ?? null;
  customTestRoleLookup = hooks.resolveRole ?? null;
}

// Short-lived server-side cache of verified Firestore admin roles (keyed by verified UID)
const roleCache = new Map<string, { role: ServerRole; expiresAt: number }>();
const ROLE_CACHE_TTL_MS = 60_000;

/**
 * Verifies administrator status against the server-controlled Firestore `admins/{emailDocId}`
 * collection using the caller's cryptographically verified Firebase ID token.
 * Works on both Starter Tier and User-Owned Firebase projects without weakening firestore.rules.
 */
async function lookupServerControlledAdminRole(
  decoded: DecodedIdToken,
  rawToken: string
): Promise<ServerRole> {
  if (customTestRoleLookup) {
    return customTestRoleLookup(decoded, rawToken);
  }

  const email = (decoded.email || '').toLowerCase().trim();
  const emailVerified = Boolean(decoded.email_verified);

  // 1. Firebase Custom Claims (cryptographically signed inside the ID Token by Firebase Auth)
  const claimRole = typeof decoded.role === 'string' ? decoded.role.toLowerCase() : '';
  if (emailVerified) {
    if (claimRole === 'super_admin' || decoded.super_admin === true) return 'super_admin';
    if (claimRole === 'admin' || decoded.admin === true) return 'admin';
    if (claimRole === 'editor' || decoded.editor === true) return 'editor';
  }

  // 2. Explicit server-configured Super Admin UID allowlist
  if (EXPLICIT_SUPER_ADMIN_UIDS.has(decoded.uid)) {
    return 'super_admin';
  }

  // 3. Bootstrapped Super Admin (requires cryptographically verified Google/Firebase ID token + verified email)
  // NEVER grants admin based on @gmail.com domain or unverified headers.
  if (emailVerified && email && email === BOOTSTRAPPED_SUPER_ADMIN_EMAIL) {
    return 'super_admin';
  }

  // 4. Server-to-server check against Firestore `admins/{emailDocId}` (writable ONLY by super admin in firestore.rules)
  if (emailVerified && email) {
    const cached = roleCache.get(decoded.uid);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.role;
    }

    try {
      const docId = emailToDocId(email);
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        FIREBASE_PROJECT_ID
      )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents/admins/${encodeURIComponent(
        docId
      )}`;

      const resp = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${rawToken}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4000),
      });

      if (resp.ok) {
        const doc = (await resp.json()) as {
          fields?: {
            active?: { booleanValue?: boolean };
            role?: { stringValue?: string };
            email?: { stringValue?: string };
          };
        };
        const isActive = doc.fields?.active?.booleanValue === true;
        const storedEmail = (doc.fields?.email?.stringValue || '').toLowerCase().trim();
        const storedRole = (doc.fields?.role?.stringValue || '').toLowerCase().trim();

        if (isActive && storedEmail === email) {
          const mapped: ServerRole =
            storedRole === 'admin'
              ? 'admin'
              : storedRole === 'support' || storedRole === 'finance' || storedRole === 'editor'
              ? 'editor'
              : 'user';
          roleCache.set(decoded.uid, { role: mapped, expiresAt: Date.now() + ROLE_CACHE_TTL_MS });
          return mapped;
        }
      }
    } catch {
      // Fail closed to 'user' on any lookup error
    }
    roleCache.set(decoded.uid, { role: 'user', expiresAt: Date.now() + 15_000 });
  }

  return 'user';
}

export function extractBearerToken(req: express.Request): string | null {
  const header = req.header('authorization') || req.header('Authorization');
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+([^\s]+)$/i);
  if (!match || !match[1] || match[1].length < 20) return null;
  return match[1].trim();
}

/**
 * Cryptographically verifies a Firebase ID Token via Firebase Admin SDK.
 * Rejects missing, malformed, expired, revoked (when enabled), or invalid tokens.
 */
export async function verifyFirebaseBearerToken(rawToken: string): Promise<VerifiedAuthContext> {
  const checkRevoked = process.env.FIREBASE_CHECK_REVOKED === 'true';
  const decoded: DecodedIdToken = customTestTokenVerifier
    ? await customTestTokenVerifier(rawToken, checkRevoked)
    : await firebaseAdminAuth.verifyIdToken(rawToken, checkRevoked);

  if (!decoded || typeof decoded.uid !== 'string' || !decoded.uid.trim()) {
    throw new Error('INVALID_TOKEN_UID');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof decoded.exp === 'number' && decoded.exp <= nowSec) {
    throw new Error('TOKEN_EXPIRED');
  }

  const role = await lookupServerControlledAdminRole(decoded, rawToken);
  return {
    uid: decoded.uid,
    email: (decoded.email || '').toLowerCase().trim(),
    emailVerified: Boolean(decoded.email_verified),
    role,
    authTime: decoded.auth_time,
    rawToken,
    claims: decoded as Record<string, unknown>,
  };
}

export function isAdminRole(role?: ServerRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function isStaffRole(role?: ServerRole): boolean {
  return role === 'editor' || role === 'admin' || role === 'super_admin';
}

/**
 * Mandatory Firebase Authentication Middleware.
 * Completely ignores all client-supplied identity headers (x-user-id, x-user-email,
 * x-admin-email, x-sheelati-uid, x-sheelati-admin-email) and body userId fields.
 */
export async function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({
      error: 'يرجى تسجيل الدخول وإرسال رمز المصادقة (Firebase ID Token) في ترويسة Authorization.',
      code: 'AUTH_TOKEN_MISSING',
    });
  }

  try {
    req.auth = await verifyFirebaseBearerToken(token);
    return next();
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    const isExpired =
      code === 'auth/id-token-expired' || msg.includes('expired') || msg === 'TOKEN_EXPIRED';
    const isRevoked = code === 'auth/id-token-revoked' || msg.includes('revoked');

    return res.status(401).json({
      error: isExpired
        ? 'انتهت صلاحية جلسة الدخول. يرجى تحديث الجلسة والمحاولة مجدداً.'
        : isRevoked
        ? 'تم إلغاء صلاحية جلسة الدخول. يرجى إعادة تسجيل الدخول.'
        : 'رمز المصادقة غير صالح أو تالف.',
      code: isExpired
        ? 'AUTH_TOKEN_EXPIRED'
        : isRevoked
        ? 'AUTH_TOKEN_REVOKED'
        : 'AUTH_TOKEN_INVALID',
    });
  }
}

/**
 * Optional Authentication Middleware (used on endpoints that serve public-safe data to guests
 * and enriched/privileged data only to cryptographically verified callers).
 * If a Bearer token IS present but invalid, it fails closed with 401.
 */
export async function optionalAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const rawHeader = req.header('authorization') || req.header('Authorization');
  if (!rawHeader) {
    return next();
  }
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({
      error: 'تنسيق ترويسة Authorization غير صالح.',
      code: 'AUTH_HEADER_MALFORMED',
    });
  }
  try {
    req.auth = await verifyFirebaseBearerToken(token);
    return next();
  } catch {
    return res.status(401).json({
      error: 'رمز المصادقة المرسل غير صالح أو منتهي الصلاحية.',
      code: 'AUTH_TOKEN_INVALID',
    });
  }
}

/**
 * Centralized Role-Based Authorization Middleware.
 */
export function requireRoles(allowedRoles: ServerRole[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!req.auth) {
      return res.status(401).json({
        error: 'المصادقة مطلوبة للوصول إلى هذا المورد.',
        code: 'AUTH_REQUIRED',
      });
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return res.status(403).json({
        error: 'غير مصرح لك بالوصول إلى هذه الصلاحية الإدارية.',
        code: 'FORBIDDEN_INSUFFICIENT_ROLE',
      });
    }
    return next();
  };
}

export const requireAdmin = [requireAuth, requireRoles(['admin', 'super_admin'])];
export const requireSuperAdmin = [requireAuth, requireRoles(['super_admin'])];
export const requireStaff = [requireAuth, requireRoles(['editor', 'admin', 'super_admin'])];
