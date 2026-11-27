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
        const verifiedUser = await verifyFirebaseIdToken(token);
        if (!verifiedUser.emailVerified) {
          res.status(403).json({ error: 'Verified email required to upload attachments.' });
          return;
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
