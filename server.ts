import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const FIREBASE_CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

let firebaseProjectId = '';
try {
  if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf-8')) as {
      projectId?: string;
    };
    firebaseProjectId = parsed.projectId || '';
  }
} catch {
  firebaseProjectId = '';
}

const VALID_CATEGORIES = ['Billing', 'Technical Issue', 'Account Access', 'General'] as const;
const VALID_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'] as const;
const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
};

// ============================================================================
// Gemini Server Client
// ============================================================================
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// ============================================================================
// Lightweight Rate Limiter (per IP)
// ============================================================================
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = rateBuckets.get(ip);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

// ============================================================================
// Firebase ID Token Cryptographic Verification (No Admin SDK / IAM required)
// ============================================================================
interface CachedCerts {
  certs: Record<string, string>;
  expiresAt: number;
}
let certCache: CachedCerts | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase public signing certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await resp.json()) as Record<string, string>;
  certCache = { certs, expiresAt: now + maxAgeSec * 1000 };
  return certs;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser> {
  if (!firebaseProjectId) {
    throw new Error('Firebase project configuration is missing.');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signing algorithm.');
  }
  const certs = await getFirebasePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown signing key identifier.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = Buffer.from(sigB64, 'base64url');
  if (!verifier.verify(cert, signature)) {
    throw new Error('Invalid token signature.');
  }

  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${firebaseProjectId}`;
  if (
    payload.aud !== firebaseProjectId ||
    payload.iss !== expectedIssuer ||
    !payload.sub ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    (typeof payload.iat === 'number' && payload.iat > nowSec + 300)
  ) {
    throw new Error('Authentication token expired or invalid for this project.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: payload.email_verified === true,
  };
}

function validateFileMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return mimeType === 'text/plain';
  if (mimeType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/gif') {
    return buffer.subarray(0, 4).toString('ascii') === 'GIF8';
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (mimeType === 'text/plain') {
    return true;
  }
  return false;
}

// ============================================================================
// Microsoft Active Directory (Entra ID / Azure AD) OAuth 2.0 + OIDC (PKCE)
// ============================================================================
const VALID_ROLES = ['admin', 'assigner', 'officer', 'client', 'auditor'] as const;
type DesklineRole = (typeof VALID_ROLES)[number];

const ROLE_LABELS: Record<DesklineRole, string> = {
  admin: 'Administrator',
  assigner: 'Ticket Assigner',
  officer: 'Officer',
  client: 'Client',
  auditor: 'Auditor',
};

const AD_SESSION_SECRET =
  process.env.AD_SESSION_SECRET && process.env.AD_SESSION_SECRET.trim().length >= 16
    ? process.env.AD_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

interface AdSessionUser {
  uid: string;
  displayName: string;
  email: string;
  upn: string;
  department: string;
  jobTitle: string;
  role: DesklineRole;
  tenantId: string;
  groups: string[];
}

interface PendingAdFlow {
  expectedRole: DesklineRole;
  codeVerifier: string;
  nonce: string;
  redirectUri: string;
  expiresAt: number;
}

interface ActiveAdSession {
  sessionId: string;
  user: AdSessionUser;
  expiresAt: number;
}

interface PendingAdExchange {
  token: string;
  user: AdSessionUser;
  expiresAt: number;
}

const pendingAdFlows = new Map<string, PendingAdFlow>();
const activeAdSessions = new Map<string, ActiveAdSession>();
const pendingAdExchanges = new Map<string, PendingAdExchange>();

function cleanupExpiredAdStores(): void {
  const now = Date.now();
  for (const [k, v] of pendingAdFlows.entries()) {
    if (v.expiresAt <= now) pendingAdFlows.delete(k);
  }
  for (const [k, v] of activeAdSessions.entries()) {
    if (v.expiresAt <= now) activeAdSessions.delete(k);
  }
  for (const [k, v] of pendingAdExchanges.entries()) {
    if (v.expiresAt <= now) pendingAdExchanges.delete(k);
  }
}

function parseCsvEnv(name: string): string[] {
  const raw = process.env[name];
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 0);
}

function getAdConfig() {
  const tenantId = (process.env.AD_TENANT_ID || '').trim();
  const clientId = (process.env.AD_CLIENT_ID || '').trim();
  const clientSecret = (process.env.AD_CLIENT_SECRET || '').trim();
  const appUrlRaw = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const baseUrl =
    appUrlRaw && appUrlRaw !== 'MY_APP_URL' && /^https?:\/\//i.test(appUrlRaw)
      ? appUrlRaw
      : `http://localhost:${PORT}`;
  const callbackUrl = `${baseUrl}/auth/ad/callback`;
  const validTenant = /^[a-zA-Z0-9.-]{2,128}$/.test(tenantId);
  const configured = Boolean(validTenant && clientId && clientSecret);
  const hasGroupMapping =
    parseCsvEnv('AD_ROLE_ADMIN_GROUPS').length > 0 ||
    parseCsvEnv('AD_ROLE_ASSIGNER_GROUPS').length > 0 ||
    parseCsvEnv('AD_ROLE_OFFICER_GROUPS').length > 0 ||
    parseCsvEnv('AD_ROLE_AUDITOR_GROUPS').length > 0;

  return {
    tenantId,
    clientId,
    clientSecret,
    callbackUrl,
    validTenant,
    configured,
    hasGroupMapping,
  };
}

function resolveAdUserRole(params: {
  email: string;
  upn: string;
  appRoles: string[];
  groupTokens: string[];
}): DesklineRole {
  const identities = [params.email, params.upn]
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  const normalizedRoles = params.appRoles.map((r) => r.trim().toLowerCase());
  const normalizedGroups = params.groupTokens.map((g) => g.trim().toLowerCase());

  const matchesList = (values: string[], allowlist: string[]) =>
    allowlist.length > 0 && values.some((v) => allowlist.includes(v));

  if (
    matchesList(identities, parseCsvEnv('AD_ROLE_ADMIN_USERS')) ||
    matchesList(normalizedGroups, parseCsvEnv('AD_ROLE_ADMIN_GROUPS')) ||
    normalizedRoles.some((r) => r === 'admin' || r === 'administrator' || r === 'deskline.admin')
  ) {
    return 'admin';
  }
  if (
    matchesList(identities, parseCsvEnv('AD_ROLE_ASSIGNER_USERS')) ||
    matchesList(normalizedGroups, parseCsvEnv('AD_ROLE_ASSIGNER_GROUPS')) ||
    normalizedRoles.some((r) => r === 'assigner' || r === 'ticket.assigner' || r === 'deskline.assigner')
  ) {
    return 'assigner';
  }
  if (
    matchesList(identities, parseCsvEnv('AD_ROLE_OFFICER_USERS')) ||
    matchesList(normalizedGroups, parseCsvEnv('AD_ROLE_OFFICER_GROUPS')) ||
    normalizedRoles.some((r) => r === 'officer' || r === 'deskline.officer')
  ) {
    return 'officer';
  }
  if (
    matchesList(identities, parseCsvEnv('AD_ROLE_AUDITOR_USERS')) ||
    matchesList(normalizedGroups, parseCsvEnv('AD_ROLE_AUDITOR_GROUPS')) ||
    normalizedRoles.some((r) => r === 'auditor' || r === 'deskline.auditor')
  ) {
    return 'auditor';
  }

  return 'client';
}

function signAdSessionToken(sessionId: string, expSec: number): string {
  const payload = Buffer.from(JSON.stringify({ sid: sessionId, exp: expSec })).toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', AD_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `ad.${payload}.${sig}`;
}

function verifyAdSessionToken(token: string): ActiveAdSession | null {
  if (!token.startsWith('ad.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', AD_SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      sid?: string;
      exp?: number;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed.sid || typeof parsed.exp !== 'number' || parsed.exp <= nowSec) {
      return null;
    }
    const session = activeAdSessions.get(parsed.sid);
    if (!session || session.expiresAt <= Date.now()) {
      if (parsed.sid) activeAdSessions.delete(parsed.sid);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8')) as Record<
      string,
      unknown
    >;
  } catch {
    return null;
  }
}

function renderAdCallbackHtml(payload: {
  type: 'AD_OAUTH_CODE' | 'AD_OAUTH_ERROR';
  code?: string;
  error?: string;
}): string {
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText =
    payload.type === 'AD_OAUTH_CODE'
      ? 'Active Directory authentication succeeded. This window will close automatically.'
      : 'Active Directory sign-in did not complete. Returning to Deskline...';
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Deskline Active Directory Sign-In</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #FAF8F6; color: #1E293B; padding: 24px; text-align: center; }
      .card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 24px 28px; max-width: 420px; }
      h1 { font-size: 16px; margin: 0 0 8px; color: #0F172A; }
      p { font-size: 13px; margin: 0; color: #475569; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>Deskline Authentication</h1>
      <p>${statusText}</p>
    </div>
    <script>
      (function () {
        var payload = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(payload, '*');
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`;
}

// ============================================================================
// Express App Initialization
// ============================================================================
async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // --------------------------------------------------------------------------
  // Microsoft Active Directory (Entra ID / Azure AD) OAuth 2.0 + OIDC Routes
  // --------------------------------------------------------------------------
  app.get('/api/auth/ad/config', (_req: Request, res: Response) => {
    const cfg = getAdConfig();
    res.json({
      configured: cfg.configured,
      callbackUrl: cfg.callbackUrl,
      tenantConfigured: cfg.validTenant,
      hasGroupMapping: cfg.hasGroupMapping,
    });
  });

  app.get('/api/auth/ad/url', rateLimit(30, 60_000), (req: Request, res: Response) => {
    cleanupExpiredAdStores();
    const rawRole = typeof req.query.role === 'string' ? req.query.role.trim().toLowerCase() : '';
    if (!(VALID_ROLES as readonly string[]).includes(rawRole)) {
      res.status(400).json({ error: 'A valid Deskline role portal must be specified.' });
      return;
    }
    const expectedRole = rawRole as DesklineRole;
    const cfg = getAdConfig();
    if (!cfg.configured) {
      const missingVars: string[] = [];
      if (!cfg.validTenant) missingVars.push('AD_TENANT_ID');
      if (!cfg.clientId) missingVars.push('AD_CLIENT_ID');
      if (!cfg.clientSecret) missingVars.push('AD_CLIENT_SECRET');
      res.status(503).json({
        error:
          'Active Directory authentication is not configured yet. Set AD_TENANT_ID, AD_CLIENT_ID, and AD_CLIENT_SECRET in your server environment secrets.',
        callbackUrl: cfg.callbackUrl,
        missingVars,
      });
      return;
    }

    const state = crypto.randomBytes(32).toString('hex');
    const nonce = crypto.randomBytes(24).toString('base64url');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    pendingAdFlows.set(state, {
      expectedRole,
      codeVerifier,
      nonce,
      redirectUri: cfg.callbackUrl,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    const scopes = ['openid', 'profile', 'email', 'User.Read'];
    if (cfg.hasGroupMapping) {
      scopes.push('GroupMember.Read.All');
    }

    const params = new URLSearchParams({
      client_id: cfg.clientId,
      response_type: 'code',
      redirect_uri: cfg.callbackUrl,
      response_mode: 'query',
      scope: scopes.join(' '),
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });

    const authorizeUrl = `https://login.microsoftonline.com/${encodeURIComponent(
      cfg.tenantId
    )}/oauth2/v2.0/authorize?${params.toString()}`;

    res.json({ url: authorizeUrl, callbackUrl: cfg.callbackUrl });
  });

  const handleAdCallback = async (req: Request, res: Response) => {
    cleanupExpiredAdStores();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    const errorParam = typeof req.query.error === 'string' ? req.query.error : '';
    const errorDesc =
      typeof req.query.error_description === 'string' ? req.query.error_description : '';
    if (errorParam) {
      res.status(400).send(
        renderAdCallbackHtml({
          type: 'AD_OAUTH_ERROR',
          error: (errorDesc || `Active Directory returned an error (${errorParam}).`).slice(0, 260),
        })
      );
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    if (!code || !state) {
      res.status(400).send(
        renderAdCallbackHtml({
          type: 'AD_OAUTH_ERROR',
          error: 'Missing authorization code or state parameter from Active Directory.',
        })
      );
      return;
    }

    const flow = pendingAdFlows.get(state);
    pendingAdFlows.delete(state);
    if (!flow || flow.expiresAt <= Date.now()) {
      res.status(400).send(
        renderAdCallbackHtml({
          type: 'AD_OAUTH_ERROR',
          error: 'Active Directory sign-in session expired. Please try signing in again.',
        })
      );
      return;
    }

    const cfg = getAdConfig();
    if (!cfg.configured) {
      res.status(503).send(
        renderAdCallbackHtml({
          type: 'AD_OAUTH_ERROR',
          error: 'Active Directory configuration is unavailable on the server.',
        })
      );
      return;
    }

    try {
      const tokenEndpoint = `https://login.microsoftonline.com/${encodeURIComponent(
        cfg.tenantId
      )}/oauth2/v2.0/token`;

      const form = new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: flow.redirectUri,
        code_verifier: flow.codeVerifier,
      });

      const tokenResp = await fetch(tokenEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        id_token?: string;
        error?: string;
        error_description?: string;
      };

      if (!tokenResp.ok || !tokenData.access_token || !tokenData.id_token) {
        res.status(401).send(
          renderAdCallbackHtml({
            type: 'AD_OAUTH_ERROR',
            error: (
              tokenData.error_description ||
              tokenData.error ||
              'Could not exchange Active Directory authorization code.'
            ).slice(0, 260),
          })
        );
        return;
      }

      // Verify ID token claims received directly over TLS from Microsoft token endpoint
      const idClaims = decodeJwtPayload(tokenData.id_token);
      const nowSec = Math.floor(Date.now() / 1000);
      if (
        !idClaims ||
        idClaims.aud !== cfg.clientId ||
        idClaims.nonce !== flow.nonce ||
        typeof idClaims.exp !== 'number' ||
        idClaims.exp <= nowSec
      ) {
        res.status(401).send(
          renderAdCallbackHtml({
            type: 'AD_OAUTH_ERROR',
            error: 'Active Directory identity token validation failed. Please sign in again.',
          })
        );
        return;
      }

      // Fetch authoritative profile from Microsoft Graph
      const profileResp = await fetch(
        'https://graph.microsoft.com/v1.0/me?$select=id,displayName,mail,userPrincipalName,jobTitle,department',
        {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        }
      );

      let profile: {
        id?: string;
        displayName?: string;
        mail?: string;
        userPrincipalName?: string;
        jobTitle?: string;
        department?: string;
      } = {};
      if (profileResp.ok) {
        profile = (await profileResp.json()) as typeof profile;
      }

      const objectId =
        (typeof profile.id === 'string' && profile.id) ||
        (typeof idClaims.oid === 'string' && idClaims.oid) ||
        (typeof idClaims.sub === 'string' && idClaims.sub) ||
        '';
      if (!objectId) {
        res.status(401).send(
          renderAdCallbackHtml({
            type: 'AD_OAUTH_ERROR',
            error: 'Active Directory account identifier could not be verified.',
          })
        );
        return;
      }

      const upn =
        (typeof profile.userPrincipalName === 'string' && profile.userPrincipalName) ||
        (typeof idClaims.preferred_username === 'string' && idClaims.preferred_username) ||
        '';
      const email =
        (typeof profile.mail === 'string' && profile.mail) ||
        (typeof idClaims.email === 'string' && idClaims.email) ||
        upn;
      const displayName = (
        (typeof profile.displayName === 'string' && profile.displayName) ||
        (typeof idClaims.name === 'string' && idClaims.name) ||
        email.split('@')[0] ||
        'Active Directory User'
      ).slice(0, 100);

      const appRoles = Array.isArray(idClaims.roles)
        ? idClaims.roles.filter((r): r is string => typeof r === 'string')
        : [];
      const groupTokens: string[] = Array.isArray(idClaims.groups)
        ? idClaims.groups.filter((g): g is string => typeof g === 'string')
        : [];

      // Query AD security group memberships when group mapping is enabled
      if (cfg.hasGroupMapping) {
        try {
          const memberResp = await fetch(
            'https://graph.microsoft.com/v1.0/me/memberOf?$select=id,displayName',
            {
              headers: { Authorization: `Bearer ${tokenData.access_token}` },
            }
          );
          if (memberResp.ok) {
            const memberData = (await memberResp.json()) as {
              value?: Array<{ id?: string; displayName?: string }>;
            };
            if (Array.isArray(memberData.value)) {
              for (const g of memberData.value) {
                if (typeof g.id === 'string' && g.id) groupTokens.push(g.id);
                if (typeof g.displayName === 'string' && g.displayName) {
                  groupTokens.push(g.displayName);
                }
              }
            }
          }
        } catch {
          // Proceed with ID token claims & email role mapping
        }
      }

      const resolvedRole = resolveAdUserRole({
        email,
        upn,
        appRoles,
        groupTokens,
      });

      // Enforce separate per-role login portal match
      if (resolvedRole !== flow.expectedRole) {
        res.status(403).send(
          renderAdCallbackHtml({
            type: 'AD_OAUTH_ERROR',
            error: `Your Active Directory account (${email || displayName}) is authorized as ${ROLE_LABELS[resolvedRole]}, not ${ROLE_LABELS[flow.expectedRole]}. Please open the ${ROLE_LABELS[resolvedRole]} login portal to sign in.`,
          })
        );
        return;
      }

      const sessionId = crypto.randomUUID();
      const ttlMs = 8 * 60 * 60 * 1000;
      const expiresAt = Date.now() + ttlMs;
      const user: AdSessionUser = {
        uid: `ad_${objectId}`,
        displayName,
        email,
        upn,
        department: typeof profile.department === 'string' ? profile.department.slice(0, 80) : '',
        jobTitle: typeof profile.jobTitle === 'string' ? profile.jobTitle.slice(0, 100) : '',
        role: resolvedRole,
        tenantId: typeof idClaims.tid === 'string' ? idClaims.tid : cfg.tenantId,
        groups: Array.from(new Set(groupTokens)).slice(0, 30),
      };

      activeAdSessions.set(sessionId, { sessionId, user, expiresAt });
      const signedToken = signAdSessionToken(sessionId, Math.floor(expiresAt / 1000));

      const exchangeCode = crypto.randomBytes(24).toString('base64url');
      pendingAdExchanges.set(exchangeCode, {
        token: signedToken,
        user,
        expiresAt: Date.now() + 60 * 1000,
      });

      res.status(200).send(
        renderAdCallbackHtml({
          type: 'AD_OAUTH_CODE',
          code: exchangeCode,
        })
      );
    } catch (err) {
      console.error('Active Directory callback error:', err);
      res.status(500).send(
        renderAdCallbackHtml({
          type: 'AD_OAUTH_ERROR',
          error: 'Unable to complete Active Directory authentication. Please try again.',
        })
      );
    }
  };

  app.get(['/auth/ad/callback', '/auth/ad/callback/'], handleAdCallback);

  app.post(
    '/api/auth/ad/exchange',
    express.json({ limit: '16kb' }),
    rateLimit(30, 60_000),
    (req: Request, res: Response) => {
      cleanupExpiredAdStores();
      const body = req.body as { code?: unknown };
      const code = typeof body?.code === 'string' ? body.code.trim() : '';
      if (!code) {
        res.status(400).json({ error: 'Exchange code is required.' });
        return;
      }
      const entry = pendingAdExchanges.get(code);
      pendingAdExchanges.delete(code);
      if (!entry || entry.expiresAt <= Date.now()) {
        res.status(401).json({ error: 'Authentication code expired or invalid.' });
        return;
      }
      res.json({ token: entry.token, user: entry.user });
    }
  );

  app.get('/api/auth/ad/me', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = verifyAdSessionToken(token);
    if (!session) {
      res.status(401).json({ error: 'Not authenticated with Active Directory.' });
      return;
    }
    res.json({ user: session.user });
  });

  app.post('/api/auth/ad/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = verifyAdSessionToken(token);
    if (session) {
      activeAdSessions.delete(session.sessionId);
    }
    res.json({ ok: true });
  });

  // --------------------------------------------------------------------------
  // POST /api/ai/triage — Auto-categorize & suggest priority from ticket text
  // --------------------------------------------------------------------------
  app.post(
    '/api/ai/triage',
    express.json({ limit: '64kb' }),
    rateLimit(30, 60_000),
    async (req: Request, res: Response) => {
      try {
        const body = req.body as { title?: unknown; description?: unknown };
        const title = typeof body?.title === 'string' ? body.title.trim() : '';
        const description = typeof body?.description === 'string' ? body.description.trim() : '';

        if (title.length < 2 && description.length < 10) {
          res.status(400).json({
            error: 'Please enter a ticket title or description before running AI classification.',
          });
          return;
        }
        if (title.length > 200 || description.length > 5000) {
          res.status(400).json({ error: 'Input exceeds maximum allowed length.' });
          return;
        }

        const ai = getGeminiClient();
        const prompt = [
          'Analyze the following IT and customer support ticket and determine the best category and priority level.',
          `Ticket Title: ${title || '(none provided yet)'}`,
          `Ticket Description: ${description || '(none provided yet)'}`,
          '',
          'Category rules:',
          '- Billing: invoices, refunds, duplicate charges, payment methods, subscription seats, renewals.',
          '- Technical Issue: outages, bugs, 5xx errors, slow performance, webhook failures, integrations, broken UI.',
          '- Account Access: SSO/Okta/SAML lockouts, MFA/2FA resets, password resets, RBAC permissions, login failures.',
          '- General: product questions, feature requests, documentation, onboarding, export requests.',
          '',
          'Priority rules:',
          '- Urgent: complete production outage, org-wide login lockout, active data loss, security incident, payroll/billing halt.',
          '- High: major broken workflow affecting multiple users or time-sensitive deadline with no easy workaround.',
          '- Medium: partial degradation or single-user issue with a workaround.',
          '- Low: general inquiry, minor UI issue, documentation or feature request.',
        ].join('\n');

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction:
              'You are a senior IT and SaaS support triage specialist. Classify incoming tickets accurately into the exact allowed categories and priorities, with a concise one-sentence rationale (max 160 characters).',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                category: {
                  type: Type.STRING,
                  description:
                    'Exact category: Billing, Technical Issue, Account Access, or General.',
                },
                priority: {
                  type: Type.STRING,
                  description: 'Exact priority: Low, Medium, High, or Urgent.',
                },
                reasoning: {
                  type: Type.STRING,
                  description: 'One concise sentence explaining the classification.',
                },
              },
              required: ['category', 'priority', 'reasoning'],
            },
          },
        });

        const rawText = (response.text ?? '').trim();
        const parsed = JSON.parse(rawText) as {
          category?: string;
          priority?: string;
          reasoning?: string;
        };

        const category = VALID_CATEGORIES.includes(
          parsed.category as (typeof VALID_CATEGORIES)[number]
        )
          ? parsed.category
          : 'General';
        const priority = VALID_PRIORITIES.includes(
          parsed.priority as (typeof VALID_PRIORITIES)[number]
        )
          ? parsed.priority
          : 'Medium';
        const reasoning =
          typeof parsed.reasoning === 'string' && parsed.reasoning.trim().length > 0
            ? parsed.reasoning.trim().slice(0, 240)
            : 'Classified based on issue keywords and reported impact.';

        res.json({ category, priority, reasoning });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to classify ticket with AI.';
        const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
        res.status(status).json({ error: message });
      }
    }
  );

  // --------------------------------------------------------------------------
  // POST /api/ai/draft-reply — Summarize ticket thread & generate agent reply
  // --------------------------------------------------------------------------
  app.post(
    '/api/ai/draft-reply',
    express.json({ limit: '256kb' }),
    rateLimit(25, 60_000),
    async (req: Request, res: Response) => {
      try {
        const body = req.body as {
          ticket?: {
            ticketKey?: unknown;
            title?: unknown;
            category?: unknown;
            priority?: unknown;
            status?: unknown;
            description?: unknown;
            requesterName?: unknown;
          };
          comments?: Array<{
            authorName?: unknown;
            authorRole?: unknown;
            body?: unknown;
            isInternal?: unknown;
          }>;
          tone?: unknown;
          agentName?: unknown;
        };

        const ticket = body?.ticket;
        if (
          !ticket ||
          typeof ticket.title !== 'string' ||
          typeof ticket.description !== 'string'
        ) {
          res.status(400).json({ error: 'Valid ticket context is required.' });
          return;
        }

        const safeTone =
          body.tone === 'concise' || body.tone === 'technical' ? body.tone : 'empathetic';
        const agentName =
          typeof body.agentName === 'string' && body.agentName.trim()
            ? body.agentName.trim().slice(0, 80)
            : 'Support Team';

        const safeComments = Array.isArray(body.comments)
          ? body.comments.slice(-25).map((c) => ({
              authorName:
                typeof c.authorName === 'string' ? c.authorName.slice(0, 80) : 'Participant',
              authorRole: c.authorRole === 'agent' ? 'agent' : 'user',
              isInternal: c.isInternal === true,
              body: typeof c.body === 'string' ? c.body.slice(0, 2000) : '',
            }))
          : [];

        const threadTranscript =
          safeComments.length > 0
            ? safeComments
                .map(
                  (c, idx) =>
                    `${idx + 1}. [${c.isInternal ? 'INTERNAL AGENT NOTE - DO NOT QUOTE VERBATIM TO CUSTOMER' : c.authorRole.toUpperCase()}] ${c.authorName}: ${c.body}`
                )
                .join('\n')
            : '(No replies yet)';

        const ai = getGeminiClient();
        const prompt = [
          `Ticket ID: ${typeof ticket.ticketKey === 'string' ? ticket.ticketKey.slice(0, 24) : 'Ticket'}`,
          `Title: ${ticket.title.slice(0, 160)}`,
          `Category: ${typeof ticket.category === 'string' ? ticket.category.slice(0, 40) : 'General'}`,
          `Priority: ${typeof ticket.priority === 'string' ? ticket.priority.slice(0, 20) : 'Medium'}`,
          `Current Status: ${typeof ticket.status === 'string' ? ticket.status.slice(0, 30) : 'Open'}`,
          `Requester: ${typeof ticket.requesterName === 'string' ? ticket.requesterName.slice(0, 100) : 'Customer'}`,
          '',
          `Original Description:\n${ticket.description.slice(0, 5000)}`,
          '',
          `Conversation History:\n${threadTranscript}`,
          '',
          `Requested Reply Tone: ${safeTone}`,
          `Sign-off Agent Name: ${agentName}`,
        ].join('\n');

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction:
              'You are an experienced enterprise customer support lead helping an agent respond to a support ticket. First summarize the thread concisely for the agent (including key facts from internal notes). Second, list 2-4 brief key takeaways/next steps. Third, draft a polite, clear, helpful public reply addressed to the requester. NEVER expose internal agent notes, internal tool names, or private comments directly in the public draftReply. Keep draftReply practical, empathetic, and ready to send (around 80-170 words).',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: {
                  type: Type.STRING,
                  description:
                    'Concise 2-3 sentence summary of the ticket and conversation thread for the agent.',
                },
                keyPoints: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '2 to 4 concise bullet takeaways or blockers.',
                },
                draftReply: {
                  type: Type.STRING,
                  description: 'Polite, helpful public reply ready for the agent to review and send.',
                },
              },
              required: ['summary', 'keyPoints', 'draftReply'],
            },
          },
        });

        const rawText = (response.text ?? '').trim();
        const parsed = JSON.parse(rawText) as {
          summary?: string;
          keyPoints?: unknown[];
          draftReply?: string;
        };

        res.json({
          summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
          keyPoints: Array.isArray(parsed.keyPoints)
            ? parsed.keyPoints
                .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
                .slice(0, 5)
            : [],
          draftReply: typeof parsed.draftReply === 'string' ? parsed.draftReply.trim() : '',
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to generate AI draft reply.';
        const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
        res.status(status).json({ error: message });
      }
    }
  );

  // --------------------------------------------------------------------------
  // POST /api/attachments — Authenticated file/screenshot upload (<= 5 MB)
  // --------------------------------------------------------------------------
  app.post(
    '/api/attachments',
    express.json({ limit: '8mb' }),
    rateLimit(15, 60_000),
    async (req: Request, res: Response) => {
      try {
        const authHeader = req.headers.authorization || '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
        if (!token) {
          res.status(401).json({ error: 'Authentication required to upload attachments.' });
          return;
        }
        const adSession = verifyAdSessionToken(token);
        if (!adSession) {
          const verifiedUser = await verifyFirebaseIdToken(token);
          if (!verifiedUser.emailVerified) {
            res.status(403).json({ error: 'Verified email required to upload attachments.' });
            return;
          }
        }

        const body = req.body as {
          fileName?: unknown;
          mimeType?: unknown;
          dataBase64?: unknown;
        };
        const rawName = typeof body?.fileName === 'string' ? body.fileName.trim() : '';
        const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.trim() : '';
        const dataBase64 = typeof body?.dataBase64 === 'string' ? body.dataBase64.trim() : '';

        const ext = ALLOWED_MIME_TYPES[mimeType];
        if (!ext) {
          res.status(400).json({
            error: 'Unsupported file type. Allowed formats: PNG, JPG, WebP, GIF, PDF, TXT.',
          });
          return;
        }
        if (!dataBase64) {
          res.status(400).json({ error: 'File content is required.' });
          return;
        }

        const buffer = Buffer.from(dataBase64, 'base64');
        if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
          res.status(400).json({ error: 'Attachment must be between 1 byte and 5 MB.' });
          return;
        }
        if (!validateFileMagicBytes(buffer, mimeType)) {
          res.status(400).json({ error: 'File contents do not match the declared file type.' });
          return;
        }

        const safeDisplayName =
          rawName.replace(/[^a-zA-Z0-9._\-\s]/g, '_').slice(0, 180) || `attachment.${ext}`;
        const storedFileName = `${crypto.randomUUID()}.${ext}`;
        const resolvedPath = path.resolve(UPLOADS_DIR, storedFileName);
        if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid upload path.' });
          return;
        }

        await fs.promises.writeFile(resolvedPath, buffer);

        res.status(201).json({
          attachmentName: safeDisplayName,
          attachmentUrl: `/api/attachments/${storedFileName}`,
          attachmentMimeType: mimeType,
          attachmentSize: buffer.length,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to upload attachment.';
        const status =
          message.includes('token') || message.includes('signature') || message.includes('expired')
            ? 401
            : 500;
        res.status(status).json({ error: message });
      }
    }
  );

  // --------------------------------------------------------------------------
  // GET /api/attachments/:fileName — Safe static attachment retrieval
  // --------------------------------------------------------------------------
  app.get('/api/attachments/:fileName', (req: Request, res: Response) => {
    const fileName = req.params.fileName || '';
    if (!/^[a-f0-9-]{36}\.(png|jpg|jpeg|webp|gif|pdf|txt)$/.test(fileName)) {
      res.status(400).json({ error: 'Invalid attachment identifier.' });
      return;
    }
    const resolvedPath = path.resolve(UPLOADS_DIR, fileName);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Attachment not found.' });
      return;
    }
    const ext = path.extname(fileName).toLowerCase();
    const isSafeImage = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Content-Disposition', isSafeImage ? 'inline' : `attachment; filename="${fileName}"`);
    res.sendFile(resolvedPath);
  });

  // --------------------------------------------------------------------------
  // Frontend Serving (Vite dev middleware vs production dist/)
  // --------------------------------------------------------------------------
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Deskline server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Deskline server:', err);
  process.exit(1);
});
